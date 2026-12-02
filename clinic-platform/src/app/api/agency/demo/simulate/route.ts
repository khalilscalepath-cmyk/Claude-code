import { z } from "zod";
import { fail, guarded, invalid, json, readJson } from "@/lib/agency/api";
import { messageView } from "@/lib/agency/activity";
import { getStore } from "@/lib/leads/store";
import { QUICK_REPLIES } from "@/lib/messaging/templates";
import { handleWhatsAppWebhook, type WebhookPayload } from "@/lib/messaging/webhook";

const schema = z.object({
  leadId: z.string().min(1).max(64),
  action: z.enum(["FAQ_PRICES", "FAQ_LOCATION", "FAQ_CHANGE", "TEXT", "STOP"]),
  text: z.string().trim().max(300).optional(),
});

/**
 * POST /api/agency/demo/simulate  { leadId, action } → acts as the patient tapping a button
 * (or typing) on the confirmation. Replies are recorded, never sent, even when WhatsApp keys
 * are set, so a sales demo can't message anyone by accident.
 */
export function POST(request: Request) {
  return guarded(request, async () => {
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const input = schema.safeParse(parsed.body);
    if (!input.success) return invalid(input.error);
    const store = await getStore();
    const lead = (await store.leads.list({ limit: 500 })).find((l) => l.id === input.data.leadId);
    if (!lead) return fail("That booking isn't in the log any more", 404);
    if (input.data.action === "STOP" && store.kind === "database") {
      return fail("STOP is only simulated in the sandbox, because it opts the number out for good", 409);
    }

    const { action } = input.data;
    const from = lead.phone.replace(/\D/g, "");
    const id = `sim-${crypto.randomUUID()}`;
    const button = QUICK_REPLIES.find((b) => b.id === action);
    const message = button
      ? { from, id, type: "button", button: { payload: button.id, text: button.label } }
      : { from, id, type: "text", text: { body: action === "STOP" ? "STOP" : input.data.text || "Is there parking at the clinic?" } };
    const payload: WebhookPayload = { entry: [{ changes: [{ value: { messages: [message] } }] }] };

    const summary = await handleWhatsAppWebhook(payload, store, { sandbox: true });
    const messages = await store.messages.list({ leadId: lead.id, limit: 20 });
    return json({ ok: true, summary, messages: messages.map(messageView) });
  });
}
