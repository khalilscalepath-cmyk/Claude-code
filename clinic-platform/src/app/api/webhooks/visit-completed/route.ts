import { z } from "zod";
import { getActiveClient, getBookableClientIds, getClient } from "@/config/client.config";
import { markVisitCompleted } from "@/lib/followup/actions";
import { dispatchDue } from "@/lib/followup/dispatch";
import { bearer, NO_STORE, perRequest, secretMatches } from "@/lib/http";
import { getStore } from "@/lib/leads/store";
import { normalizePhone } from "@/lib/phone";

/**
 * For a clinic's own booking system: report a finished visit, and the same thing happens as
 * tapping "Visit completed" on /desk (thank-you with the review button now, review reminder
 * on day 3, recall if the patient agreed). There's no Undo here, so it sends straight away.
 *
 *   POST /api/webhooks/visit-completed
 *   Authorization: Bearer $VISIT_WEBHOOK_SECRET
 *   { "phone": "+2348031234567", "reference": "BSD-7K2QM" }   (reference optional)
 *
 * Without VISIT_WEBHOOK_SECRET (16+ characters) this route doesn't exist (404).
 */
const bodySchema = z.object({
  phone: z.string().trim().min(7).max(24),
  reference: z.string().trim().max(20).optional(),
  clientId: z.string().max(64).optional(),
});

export async function POST(request: Request) {
  await perRequest();
  const secret = process.env.VISIT_WEBHOOK_SECRET?.trim();
  if (!secret || secret.length < 16) return new Response("Not found", { status: 404, headers: NO_STORE });
  if (!(await secretMatches(bearer(request), secret))) {
    return Response.json({ ok: false, error: "Not allowed" }, { status: 401, headers: NO_STORE });
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Send JSON" }, { status: 400, headers: NO_STORE });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return Response.json({ ok: false, error: "Send the patient's phone number" }, { status: 400, headers: NO_STORE });

  const clientId = parsed.data.clientId || getActiveClient().id;
  if (!getBookableClientIds().includes(clientId)) return Response.json({ ok: false, error: "Unknown clinic" }, { status: 400, headers: NO_STORE });
  const client = getClient(clientId);
  const phone = normalizePhone(parsed.data.phone, client.locale);
  if (!phone) return Response.json({ ok: false, error: "Check the phone number" }, { status: 400, headers: NO_STORE });

  const store = await getStore();
  const visits = await store.leads.listByPhone(client.id, phone);
  const ref = parsed.data.reference?.toUpperCase();
  const lead = ref
    ? visits.find((l) => l.reference === ref)
    : visits.find((l) => l.status === "booked") ?? visits.find((l) => l.status === "new" || l.status === "contacted");
  if (!lead) return Response.json({ ok: false, error: "No open booking for this number" }, { status: 404, headers: NO_STORE });

  const now = new Date();
  const result = await markVisitCompleted(store, client, lead.id, now, { delayMs: 0 });
  if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: result.status, headers: NO_STORE });
  const summary = await dispatchDue(store, { now, leadId: lead.id });
  console.info(`[visit] completed via webhook: ${lead.reference}, sent ${summary.sent}`);
  return Response.json({ ok: true, reference: lead.reference, sent: summary.sent }, { headers: NO_STORE });
}
