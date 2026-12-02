/**
 * What happens when WhatsApp tells us something: delivery receipts, a button tap, a typed
 * message, or STOP. Called by /api/webhooks/whatsapp after the signature is checked.
 */
import { getActiveClient, getBookableClientIds, getClient, type ClientConfig } from "@/config/client.config";
import type { Lead, Store } from "@/lib/leads/types";
import { whatsappEnv } from "./env";
import { optOutAnswer, quickReplyAnswer, STOP_WORDS } from "./templates";
import { sendText } from "./whatsapp";

interface WebhookMessage {
  from?: string;
  id?: string;
  type?: string;
  text?: { body?: string };
  button?: { payload?: string; text?: string };
  interactive?: { button_reply?: { id?: string; title?: string } };
}
interface WebhookStatus {
  id?: string;
  status?: string;
  timestamp?: string;
  errors?: { title?: string; message?: string; code?: number }[];
}
export interface WebhookPayload {
  entry?: { changes?: { value?: { messages?: WebhookMessage[]; statuses?: WebhookStatus[] } }[] }[];
}

export interface WebhookSummary {
  receipts: number;
  inbound: number;
  replies: number;
  optOuts: number;
}

async function reply(client: ClientConfig, lead: Lead | null, store: Store, to: string, body: string, kind: "faq" | "opt_out", sandbox: boolean) {
  const env = sandbox ? null : whatsappEnv();
  const base = { clientId: client.id, leadId: lead?.id ?? null, direction: "out" as const, channel: "whatsapp" as const, kind, to, body, template: null };
  if (!env) {
    await store.messages.create({ ...base, provider: "sandbox", providerMessageId: null, status: "sandbox", error: null, sentAt: new Date() });
    return;
  }
  try {
    const { id } = await sendText(env, { to, body });
    await store.messages.create({ ...base, provider: "whatsapp", providerMessageId: id, status: "sent", error: null, sentAt: new Date() });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await store.messages.create({ ...base, provider: "whatsapp", providerMessageId: null, status: "failed", error: reason, sentAt: null });
  }
}

export interface WebhookOptions {
  /** Record replies without sending them (the hub's "simulate a tap"). */
  sandbox?: boolean;
}

export async function handleWhatsAppWebhook(
  payload: WebhookPayload,
  store: Store,
  { sandbox = false }: WebhookOptions = {},
): Promise<WebhookSummary> {
  const summary: WebhookSummary = { receipts: 0, inbound: 0, replies: 0, optOuts: 0 };
  const values = (payload.entry ?? []).flatMap((e) => (e.changes ?? []).map((c) => c.value ?? {}));

  for (const value of values) {
    for (const s of value.statuses ?? []) {
      if (!s.id || !s.status || !["sent", "delivered", "read", "failed"].includes(s.status)) continue;
      const at = s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date();
      const error = s.errors?.[0] ? `${s.errors[0].code ?? ""} ${s.errors[0].title ?? s.errors[0].message ?? ""}`.trim() : null;
      if (await store.messages.applyReceipt(s.id, s.status as "sent" | "delivered" | "read" | "failed", at, error)) summary.receipts++;
    }

    for (const m of value.messages ?? []) {
      if (!m.from) continue;
      const phone = `+${m.from.replace(/\D/g, "")}`;
      // Which clinic is this about? The patient's latest booking tells us.
      const lead = await store.leads.latestByPhone(phone, getBookableClientIds());
      const client = lead ? getClient(lead.clientId) : getActiveClient();
      const buttonId = m.type === "button" ? m.button?.payload : m.type === "interactive" ? m.interactive?.button_reply?.id : undefined;
      const body = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? `[${m.type ?? "message"}]`;

      await store.messages.create({
        clientId: client.id,
        leadId: lead?.id ?? null,
        direction: "in",
        channel: "whatsapp",
        kind: "inbound",
        to: phone,
        body,
        template: null,
        provider: !sandbox && whatsappEnv() ? "whatsapp" : "sandbox",
        providerMessageId: m.id ?? null,
        status: "received",
        error: null,
        sentAt: new Date(),
      });
      summary.inbound++;

      if (m.type === "text" && STOP_WORDS.has((m.text?.body ?? "").trim().toUpperCase())) {
        await store.optOuts.add(client.id, phone, "whatsapp_stop");
        await reply(client, lead, store, phone, optOutAnswer(client), "opt_out", sandbox);
        summary.optOuts++;
        summary.replies++;
        continue;
      }
      if (await store.optOuts.has(client.id, phone)) continue;

      const answer = buttonId ? quickReplyAnswer(buttonId, client, lead) : null;
      if (answer) {
        await reply(client, lead, store, phone, answer, "faq", sandbox);
        summary.replies++;
      }
      // Anything typed is left for the front desk (SOP 2).
    }
  }
  return summary;
}
