/**
 * What happens when WhatsApp tells us something: delivery receipts, a button tap, a typed
 * message, or STOP. Called by /api/webhooks/whatsapp after the signature is checked.
 */
import { getActiveClient, getBookableClientIds, getClient, type ClientConfig } from "@/config/client.config";
import type { Lead, Store } from "@/lib/leads/types";
import { sendEmail } from "./email";
import { resendEnv, whatsappEnv } from "./env";
import { deliverText } from "./outbound";
import { optOutAnswer, quickReplyAnswer, STOP_WORDS } from "./templates";
import {
  attendText,
  bookingPath,
  greatNoReferralText,
  problemAlert,
  problemText,
  recallYesText,
  referralText,
  remindersStopText,
  siteUrl,
} from "./visit-templates";
import { scrub } from "@/lib/log";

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

async function reply(client: ClientConfig, lead: Lead | null, store: Store, to: string, body: string, kind: "faq" | "opt_out" | "referral" | "feedback", sandbox: boolean) {
  await deliverText(client, lead, store, to, body, kind, { sandbox });
}

/** Email the manager (or record it in the sandbox) when a patient says something wasn't right. */
async function alertManager(client: ClientConfig, lead: Lead, store: Store, sandbox: boolean) {
  const { subject, text } = problemAlert(client, lead);
  const to = client.clinic.alertEmail ?? process.env.CLINIC_ALERT_EMAIL?.trim() ?? "";
  const env = sandbox ? null : resendEnv();
  const base = {
    clientId: client.id,
    leadId: lead.id,
    direction: "out" as const,
    channel: "email" as const,
    kind: "clinic_alert" as const,
    to: to || "manager (no alert email set)",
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
    console.error(`[email] manager alert failed: ${scrub(reason)}`);
    await store.messages.create({ ...base, provider: "resend", providerMessageId: null, status: "failed", error: reason, sentAt: null });
  }
}

/**
 * Buttons on the after-visit messages. Returns true when the tap was handled.
 * Payloads look like "FEEDBACK_GREAT:<lead id>", so the answer is tied to the right visit.
 */
export async function handleVisitButton(
  buttonId: string,
  client: ClientConfig,
  lead: Lead,
  store: Store,
  { sandbox = false, now = new Date() }: { sandbox?: boolean; now?: Date } = {},
): Promise<boolean> {
  switch (buttonId) {
    case "FEEDBACK_GREAT": {
      if (lead.feedback) return true; // answered already: one referral message per visit
      let updated = (await store.leads.update(lead.id, { feedback: "great", feedbackAt: now })) ?? lead;
      if (!client.referral) {
        await reply(client, updated, store, lead.phone, greatNoReferralText(updated), "feedback", sandbox);
        return true;
      }
      if (!updated.referralCode) {
        const { randomCode } = await import("@/lib/leads/reference");
        updated = (await store.leads.update(lead.id, { referralCode: randomCode(7) })) ?? updated;
      }
      const link = `${siteUrl()}${bookingPath(client, getActiveClient().id)}?ref=${updated.referralCode}`;
      await reply(client, updated, store, lead.phone, referralText(client, updated, link), "referral", sandbox);
      return true;
    }
    case "FEEDBACK_PROBLEM": {
      if (lead.feedback === "problem") return true;
      const updated = (await store.leads.update(lead.id, { feedback: "problem", feedbackAt: now })) ?? lead;
      // The manager is calling them: no review reminder on day 3.
      await store.scheduled.cancel(lead.id, ["review_reminder"], now);
      await reply(client, updated, store, lead.phone, problemText(updated), "feedback", sandbox);
      await alertManager(client, updated, store, sandbox);
      return true;
    }
    case "ATTEND_YES": {
      const updated = (await store.leads.update(lead.id, { patientConfirmedAt: now })) ?? lead;
      await reply(client, updated, store, lead.phone, attendText(client, updated), "faq", sandbox);
      return true;
    }
    case "RECALL_YES": {
      // "#book:<treatment>" opens the booking card with that treatment already chosen.
      const link = `${siteUrl()}${bookingPath(client, getActiveClient().id)}#book:${encodeURIComponent(lead.treatmentId)}`;
      await reply(client, lead, store, lead.phone, recallYesText(link), "faq", sandbox);
      return true;
    }
    case "REMINDERS_STOP": {
      // Stop recall for every visit from this number at this clinic, not just this one.
      for (const visit of await store.leads.listByPhone(client.id, lead.phone)) {
        if (visit.remindersConsent) await store.leads.update(visit.id, { remindersConsent: false });
        await store.scheduled.cancel(visit.id, ["recall"], now);
      }
      await reply(client, lead, store, lead.phone, remindersStopText(client), "faq", sandbox);
      return true;
    }
  }
  return false;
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
      const payload = m.type === "button" ? m.button?.payload : m.type === "interactive" ? m.interactive?.button_reply?.id : undefined;
      const [buttonId, leadRef] = (payload ?? "").split(":");
      // Which booking is this about? The button says; otherwise the patient's latest booking.
      const tagged = leadRef && /^[0-9a-f-]{36}$/i.test(leadRef) ? await store.leads.get(leadRef) : null;
      const bookable = getBookableClientIds();
      const lead =
        tagged && tagged.phone === phone && bookable.includes(tagged.clientId)
          ? tagged
          : await store.leads.latestByPhone(phone, bookable);
      const client = lead ? getClient(lead.clientId) : getActiveClient();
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

      if (buttonId && lead && (await handleVisitButton(buttonId, client, lead, store, { sandbox }))) {
        summary.replies++;
        continue;
      }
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
