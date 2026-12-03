import { z } from "zod";
import { deskClient, deskGuarded, fail, json, readJson, sendQueued } from "@/lib/desk/api";
import { runDeskAction } from "@/lib/desk/act";
import { getStore } from "@/lib/leads/store";

/** Long enough to send the thank-you after the 1-minute Undo window. */
export const maxDuration = 120;

const common = {
  clientId: z.string().max(64).optional(),
  /** The row's version as this screen saw it (src/lib/desk/act.ts). */
  seen: z.string().max(40).nullable().optional(),
};
const slot = { date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), minutes: z.number().int().min(0).max(24 * 60 - 1) };
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("confirm"), ...common, ...slot }),
  z.object({ action: z.literal("change"), ...common, ...slot }),
  z.object({ action: z.enum(["complete", "no_show", "undo", "cancel"]), ...common }),
]);

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/desk/bookings/<id>  { action, date?, minutes?, seen? }
 * confirm / change (with a time), complete (Visit completed), no_show (Didn't come), undo, cancel.
 * 409 with conflict: true when another device changed the booking first.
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
    const result = await runDeskAction(store, client, id, input.data, new Date());
    if (!result.ok) return fail(result.error, result.status, result.conflict ? { conflict: true } : {});
    sendQueued(store, id, result);
    console.info(`[desk] ${input.data.action}`);
    return json({ ok: true, status: result.lead.status });
  });
}
