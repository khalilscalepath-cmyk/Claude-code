import { z } from "zod";
import { deskClient, deskGuarded, fail, json, readJson, sendQueued } from "@/lib/desk/api";
import { cancelBooking, changeTime, confirmBooking, markNoShow, markVisitCompleted, undoOutcome } from "@/lib/followup/actions";
import { getStore } from "@/lib/leads/store";

/** Long enough to send the thank-you after the 1-minute Undo window. */
export const maxDuration = 120;

const slot = { date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), minutes: z.number().int().min(0).max(24 * 60 - 1) };
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("confirm"), clientId: z.string().max(64).optional(), ...slot }),
  z.object({ action: z.literal("change"), clientId: z.string().max(64).optional(), ...slot }),
  z.object({ action: z.enum(["complete", "no_show", "undo", "cancel"]), clientId: z.string().max(64).optional() }),
]);

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/desk/bookings/<id>  { action, date?, minutes? }
 * confirm / change (with a time), complete (Visit completed), no_show (Didn't come), undo, cancel.
 */
export function POST(request: Request, { params }: Params) {
  return deskGuarded(request, async () => {
    const { id } = await params;
    if (!/^[\w-]{1,64}$/.test(id)) return fail("Booking not found", 404);
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const input = schema.safeParse(parsed.body);
    if (!input.success) return fail("Pick a day and time", 400);
    const client = deskClient(input.data.clientId);
    if (!client) return fail("No clinic is set up on this site", 404);

    const store = await getStore();
    const now = new Date();
    const data = input.data;
    const result =
      data.action === "confirm"
        ? await confirmBooking(store, client, id, { date: data.date, minutes: data.minutes }, now)
        : data.action === "change"
          ? await changeTime(store, client, id, { date: data.date, minutes: data.minutes }, now)
          : data.action === "complete"
            ? await markVisitCompleted(store, client, id, now)
            : data.action === "no_show"
              ? await markNoShow(store, client, id, now)
              : data.action === "undo"
                ? await undoOutcome(store, client, id, now)
                : await cancelBooking(store, client, id, now);
    if (!result.ok) return fail(result.error, result.status);
    sendQueued(store, id, result);
    console.info(`[desk] ${data.action}`);
    return json({ ok: true, status: result.lead.status });
  });
}
