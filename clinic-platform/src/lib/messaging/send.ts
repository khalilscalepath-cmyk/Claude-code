/**
 * The instant reply (AI Employee #4): confirm every booking on WhatsApp within seconds,
 * tell the front desk, and log how long the reply took.
 */
import type { ClientConfig } from "@/config/client.config";
import type { Lead, MessageStatus, Store } from "@/lib/leads/types";
import { sendEmail } from "./email";
import { resendEnv, whatsappEnv } from "./env";
import { clinicAlert, confirmationParams, confirmationText, QUICK_REPLIES } from "./templates";
import { sendTemplate } from "./whatsapp";

export interface ConfirmationResult {
  /** sent: on its way to the patient. sending: still waiting on WhatsApp (finishes in the background).
   *  sandbox: no keys, recorded only. skipped: opted out or limit reached. failed: WhatsApp said no. */
  status: "sent" | "sending" | "sandbox" | "skipped" | "failed";
  channel: "whatsapp" | "sms";
  /** Seconds from the request arriving to the confirmation going out. */
  seconds: number | null;
  preview: string;
  buttons: string[];
  reason: string | null;
}

/** Only real sends count: sandbox previews never reach a phone. */
const COUNTED: MessageStatus[] = ["sending", "sent", "delivered", "read"];
const MINUTE = 60_000;

/** Each number gets at most 1 confirmation every 10 minutes and 3 a day, so the form can't be used to spam someone. */
export async function confirmationLimitReason(store: Store, phone: string, now: Date): Promise<string | null> {
  const recent = await store.messages.countSince({ to: phone, kind: "confirmation", since: new Date(now.getTime() - 10 * MINUTE), statuses: COUNTED });
  if (recent >= 1) return "already confirmed in the last 10 minutes";
  const today = await store.messages.countSince({ to: phone, kind: "confirmation", since: new Date(now.getTime() - 24 * 60 * MINUTE), statuses: COUNTED });
  if (today >= 3) return "daily limit for this number reached";
  return null;
}

export interface SendOptions {
  now?: () => Date;
  /** How long to wait for WhatsApp before answering the patient's screen anyway. */
  timeoutMs?: number;
  /** Keep work running after the response (Next.js `after`). */
  defer?: (work: Promise<unknown>) => void;
}

const sleep = (ms: number) => new Promise<null>((done) => setTimeout(() => done(null), ms));

export async function sendConfirmation(
  client: ClientConfig,
  lead: Lead,
  store: Store,
  { now = () => new Date(), timeoutMs = 4000, defer }: SendOptions = {},
): Promise<ConfirmationResult> {
  const preview = confirmationText(client, lead);
  const buttons = QUICK_REPLIES.map((b) => b.label);
  const base = { channel: client.primaryChannel, preview, buttons } as const;
  const record = (status: MessageStatus, extra: { provider: "whatsapp" | "sandbox"; error?: string | null; sentAt?: Date | null }) =>
    store.messages.create({
      clientId: client.id,
      leadId: lead.id,
      direction: "out",
      channel: client.primaryChannel,
      kind: "confirmation",
      to: lead.phone,
      body: preview,
      template: extra.provider === "whatsapp" ? whatsappEnv()?.confirmationTemplate ?? null : null,
      provider: extra.provider,
      providerMessageId: null,
      status,
      error: extra.error ?? null,
      sentAt: extra.sentAt ?? null,
      createdAt: now(),
    });

  if (await store.optOuts.has(client.id, lead.phone)) {
    await record("skipped", { provider: "sandbox", error: "patient opted out" });
    return { ...base, status: "skipped", seconds: null, reason: "opted out" };
  }
  const env = client.primaryChannel === "whatsapp" ? whatsappEnv() : null;
  if (!env) {
    // Sandbox (no WhatsApp keys yet, or an SMS clinic before an SMS provider is added).
    const at = now();
    const seconds = (at.getTime() - lead.createdAt.getTime()) / 1000;
    await record("sandbox", { provider: "sandbox", sentAt: at });
    await store.leads.recordResponse(lead.id, at, seconds);
    return { ...base, status: "sandbox", seconds, reason: null };
  }

  const limit = await confirmationLimitReason(store, lead.phone, now());
  if (limit) {
    await record("skipped", { provider: "whatsapp", error: limit });
    return { ...base, status: "skipped", seconds: null, reason: limit };
  }

  const message = await record("sending", { provider: "whatsapp" });
  const attempt: Promise<ConfirmationResult> = sendTemplate(env, {
    to: lead.phone,
    name: env.confirmationTemplate,
    language: env.templateLanguage,
    bodyParams: confirmationParams(client, lead),
    quickReplyPayloads: QUICK_REPLIES.map((b) => b.id),
  }).then(
    async ({ id }) => {
      const at = now();
      const seconds = (at.getTime() - lead.createdAt.getTime()) / 1000;
      await store.messages.update(message.id, { status: "sent", providerMessageId: id, sentAt: at });
      await store.leads.recordResponse(lead.id, at, seconds);
      return { ...base, status: "sent" as const, seconds, reason: null };
    },
    async (error: unknown) => {
      const reason = error instanceof Error ? error.message : String(error);
      await store.messages.update(message.id, { status: "failed", error: reason });
      console.error(`[whatsapp] confirmation for ${lead.reference} failed: ${reason}`);
      return { ...base, status: "failed" as const, seconds: null, reason };
    },
  );

  const finished = await Promise.race([attempt, sleep(timeoutMs)]);
  if (finished) return finished;
  // WhatsApp is slow: answer the patient's screen now and let the send finish in the background.
  defer?.(attempt);
  return { ...base, status: "sending", seconds: null, reason: null };
}

/** Email the front desk about the new booking, saying whether the confirmation went out. */
export async function sendClinicAlert(
  client: ClientConfig,
  lead: Lead,
  confirmation: Promise<ConfirmationResult> | ConfirmationResult,
  store: Store,
): Promise<void> {
  const result = await confirmation;
  const outcome =
    result.status === "sending" ? { status: "sent" as const } : { status: result.status, reason: result.reason };
  const { subject, text } = clinicAlert(client, lead, outcome);
  const to = client.clinic.alertEmail ?? process.env.CLINIC_ALERT_EMAIL?.trim() ?? "";
  const env = resendEnv();
  const base = {
    clientId: client.id,
    leadId: lead.id,
    direction: "out" as const,
    channel: "email" as const,
    kind: "clinic_alert" as const,
    to: to || "front desk (no alert email set)",
    body: `${subject}\n\n${text}`,
    template: null,
  };
  if (!env || !to) {
    await store.messages.create({ ...base, provider: "sandbox", providerMessageId: null, status: "sandbox", error: null, sentAt: new Date() });
    return;
  }
  try {
    const { id } = await sendEmail(env, { to, subject, text });
    await store.messages.create({ ...base, provider: "resend", providerMessageId: id, status: "sent", error: null, sentAt: new Date() });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`[email] alert for ${lead.reference} failed: ${reason}`);
    await store.messages.create({ ...base, provider: "resend", providerMessageId: null, status: "failed", error: reason, sentAt: null });
  }
}

