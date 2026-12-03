import { z } from "zod";
import { deskClient, deskGuarded, fail, json, readJson, sendQueued } from "@/lib/desk/api";
import { addVisit } from "@/lib/followup/actions";
import { getStore } from "@/lib/leads/store";
import { normalizePhone, phoneError } from "@/lib/phone";

export const maxDuration = 30;

const schema = z.object({
  clientId: z.string().max(64).optional(),
  name: z.string().trim().min(2, "Enter the patient's name").max(80),
  phone: z.string().trim().min(6, "Enter a phone number").max(24),
  treatmentId: z.string().min(1, "Choose a treatment").max(64),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a day"),
  minutes: z.number().int().min(0).max(24 * 60 - 1),
  consent: z.boolean(),
  remindersConsent: z.boolean().optional(),
});

/** POST /api/desk/bookings → add a visit booked by phone, DM or in person. */
export function POST(request: Request) {
  return deskGuarded(request, async () => {
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const input = schema.safeParse(parsed.body);
    if (!input.success) return fail("Check the highlighted fields", 400, { fieldErrors: z.flattenError(input.error).fieldErrors });
    const client = deskClient(input.data.clientId);
    if (!client) return fail("No clinic is set up on this site", 404);
    const phone = normalizePhone(input.data.phone, client.locale);
    if (!phone) return fail("Check the highlighted fields", 400, { fieldErrors: { phone: [phoneError(client.locale)] } });

    const store = await getStore();
    const result = await addVisit(store, client, {
      name: input.data.name,
      phone,
      treatmentId: input.data.treatmentId,
      slot: { date: input.data.date, minutes: input.data.minutes },
      consent: input.data.consent,
      // Reminders need the first yes too.
      remindersConsent: input.data.consent && Boolean(input.data.remindersConsent),
    });
    if (!result.ok) return fail(result.error, result.status);
    sendQueued(store, result.lead.id, result);
    console.info("[desk] visit added");
    return json({ ok: true, id: result.lead.id }, 201);
  });
}
