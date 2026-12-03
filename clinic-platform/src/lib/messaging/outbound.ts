/**
 * Send one message to a patient and record it: through WhatsApp when the keys are set,
 * otherwise in the sandbox (recorded and shown as a preview, never sent).
 */
import type { ClientConfig } from "@/config/client.config";
import type { Lead, Message, MessageKind, Store } from "@/lib/leads/types";
import { whatsappEnv } from "./env";
import { sendTemplate, sendText, type TemplateButtonParam } from "./whatsapp";
import { classifySendError } from "./failures";
import { scrub } from "@/lib/log";

/** A recorded message. `retry` is set on a failed send when another try could work. */
export type Delivered = Message & { retry?: boolean };

export interface DeliverOptions {
  now?: Date;
  /** Record only, even when WhatsApp keys are set (the hub's demo controls). */
  sandbox?: boolean;
}

function envFor(client: ClientConfig, sandbox: boolean) {
  // SMS clinics stay in the sandbox until an SMS provider is added (Phase 2).
  return sandbox || client.primaryChannel !== "whatsapp" ? null : whatsappEnv();
}

export async function deliverTemplate(
  client: ClientConfig,
  lead: Lead,
  store: Store,
  message: { kind: MessageKind; template: string; bodyParams: string[]; buttons: TemplateButtonParam[]; preview: string },
  { now = new Date(), sandbox = false }: DeliverOptions = {},
): Promise<Delivered> {
  const env = envFor(client, sandbox);
  const base = {
    clientId: client.id,
    leadId: lead.id,
    direction: "out" as const,
    channel: client.primaryChannel,
    kind: message.kind,
    to: lead.phone,
    body: message.preview,
    createdAt: now,
  };
  if (!env) {
    return store.messages.create({ ...base, template: null, provider: "sandbox", providerMessageId: null, status: "sandbox", error: null, sentAt: now });
  }
  try {
    const { id } = await sendTemplate(env, {
      to: lead.phone,
      name: message.template,
      language: env.templateLanguage,
      bodyParams: message.bodyParams,
      buttons: message.buttons,
    });
    return store.messages.create({ ...base, template: message.template, provider: "whatsapp", providerMessageId: id, status: "sent", error: null, sentAt: new Date() });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const { retry, kind } = classifySendError(error);
    console.error(`[whatsapp] ${message.kind} message failed (${kind}): ${scrub(reason)}`);
    const failed = await store.messages.create({ ...base, template: message.template, provider: "whatsapp", providerMessageId: null, status: "failed", error: reason, sentAt: null });
    return { ...failed, retry };
  }
}

/** A plain reply. WhatsApp only allows these within 24 hours of the patient's last message. */
export async function deliverText(
  client: ClientConfig,
  lead: Lead | null,
  store: Store,
  to: string,
  body: string,
  kind: MessageKind,
  { now = new Date(), sandbox = false }: DeliverOptions = {},
): Promise<Message> {
  const env = envFor(client, sandbox);
  const base = { clientId: client.id, leadId: lead?.id ?? null, direction: "out" as const, channel: "whatsapp" as const, kind, to, body, template: null, createdAt: now };
  if (!env) {
    return store.messages.create({ ...base, provider: "sandbox", providerMessageId: null, status: "sandbox", error: null, sentAt: now });
  }
  try {
    const { id } = await sendText(env, { to, body });
    return store.messages.create({ ...base, provider: "whatsapp", providerMessageId: id, status: "sent", error: null, sentAt: new Date() });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`[whatsapp] ${kind} reply failed: ${scrub(reason)}`);
    return store.messages.create({ ...base, provider: "whatsapp", providerMessageId: null, status: "failed", error: reason, sentAt: null });
  }
}
