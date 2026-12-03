/**
 * Sends the messages that are due (SOPs 3 and 4): booked, day-before reminder, missed visit,
 * thank-you with the review button, review reminder and recall.
 *
 * Every message is a row in scheduled_messages. A run claims a row before sending it, so two
 * runs at once (or a double tap) can't send the same message twice. Each row is checked again
 * just before sending, because things change: the visit was undone, the patient replied STOP,
 * booked again, or already opened the review link.
 *
 * When WhatsApp is busy or slow, the row goes back in the queue and is tried up to 3 more times
 * over about 30 minutes (src/lib/messaging/failures.ts). The instant confirmation joins the
 * queue only for those tries. When WhatsApp says no for good, the front desk sees
 * "WhatsApp didn't go through. Call them." on that booking.
 */
import { getClient, type ClientConfig } from "@/config/client.config";
import type { Lead, MessageStatus, ScheduledKind, ScheduledMessage, Store } from "@/lib/leads/types";
import { deliverTemplate } from "@/lib/messaging/outbound";
import { whatsappEnv } from "@/lib/messaging/env";
import { nextRetryAt } from "@/lib/messaging/failures";
import { attemptConfirmation } from "@/lib/messaging/send";
import { visitMessage } from "@/lib/messaging/visit-templates";
import { addDays } from "@/lib/schedule";
import { isQuietHours, localParts } from "@/lib/zoned";
import { logFailure } from "@/lib/log";

const HOUR = 3_600_000;
/** Source of the made-up bookings shown on the demo front desk ("demo_seed", "demo_seed_desk"). */
export const DEMO_SEED_SOURCE = "demo_seed";
export const isDemoSeed = (lead: Pick<Lead, "source">) => lead.source === DEMO_SEED_SOURCE || lead.source.startsWith(`${DEMO_SEED_SOURCE}_`);
const DAY = 24 * HOUR;

/** Statuses that mean a message reached (or, in the sandbox, would have reached) the patient. */
export const DELIVERED: MessageStatus[] = ["sending", "sent", "delivered", "read", "sandbox"];
/** At most this many recall messages per clinic per run; the rest go the next day. */
export const RECALL_DAILY_CAP = 200;
/** Messages that are late by more than this are no longer right to send ("we missed you on Thu"). */
const STALE_AFTER = 3 * DAY;
/** "We've got your request" is only right soon after the request. After this, the desk calls. */
const CONFIRMATION_STALE_AFTER = 2 * HOUR;

export interface DispatchOptions {
  now?: Date;
  /** Only these clinics (default: all clinics in the queue). */
  clientIds?: string[];
  /** Only this booking: used straight after a front-desk action. */
  leadId?: string;
  /** false only for the hub's demo button: nothing reaches a phone there. */
  quietHours?: boolean;
  /** Record only, even when WhatsApp keys are set. */
  sandbox?: boolean;
  limit?: number;
  /** Stop starting new sends after this long, so the run finishes inside the time limit. */
  budgetMs?: number;
}

export interface DispatchSummary {
  sent: number;
  skipped: number;
  failed: number;
  /** Due, but held for quiet hours or the daily limit. */
  waiting: number;
  byKind: Partial<Record<ScheduledKind, number>>;
  /** Why messages were skipped, counted (never names or numbers). */
  reasons: Record<string, number>;
}

type Decision = { send: true; recallDays?: number } | { skip: string } | { later: Date; reason: string };

/** Is this message still right to send? */
async function decide(row: ScheduledMessage, lead: Lead | null, client: ClientConfig, store: Store, now: Date): Promise<Decision> {
  if (!lead) return { skip: "booking deleted" };
  if (!lead.consent) return { skip: "no consent to messages" };
  if (await store.optOuts.has(client.id, lead.phone)) return { skip: "patient replied STOP" };

  const sameAppointment = row.appointmentAt?.getTime() === lead.appointmentAt?.getTime();
  switch (row.kind) {
    case "confirmation": {
      // Another try at the instant confirmation after WhatsApp was busy.
      if (lead.status !== "new" && lead.status !== "contacted") return { skip: "front desk already took it from here" };
      if (now.getTime() - lead.createdAt.getTime() > CONFIRMATION_STALE_AFTER) return { skip: "too late to send" };
      const earlier = await store.messages.list({ leadId: lead.id, kinds: ["confirmation"], limit: 20 });
      if (earlier.some((m) => DELIVERED.includes(m.status))) return { skip: "already confirmed" };
      return { send: true };
    }

    case "booked":
      if (lead.status !== "booked") return { skip: "booking no longer confirmed" };
      if (!sameAppointment) return { skip: "booking moved" };
      if (!lead.appointmentAt || lead.appointmentAt <= now) return { skip: "appointment has passed" };
      return { send: true };

    case "reminder": {
      if (lead.status !== "booked") return { skip: "booking no longer confirmed" };
      if (!sameAppointment) return { skip: "booking moved" };
      if (!lead.appointmentAt || lead.appointmentAt <= now) return { skip: "appointment has passed" };
      const tomorrow = addDays(localParts(now, client.timeZone).date, 1);
      if (localParts(lead.appointmentAt, client.timeZone).date !== tomorrow) return { skip: "appointment is not tomorrow" };
      const justBooked = await store.messages.countSince({ to: lead.phone, kind: "booked", since: new Date(now.getTime() - 18 * HOUR), statuses: DELIVERED });
      if (justBooked > 0) return { skip: "booked message sent in the last 18 hours" };
      return { send: true };
    }

    case "no_show":
      if (lead.status !== "no_show") return { skip: "undone at the desk" };
      if (now.getTime() - (lead.statusChangedAt ?? now).getTime() > STALE_AFTER) return { skip: "too late to send" };
      return { send: true };

    case "review":
      if (lead.status !== "completed") return { skip: "undone at the desk" };
      if (now.getTime() - (lead.completedAt ?? now).getTime() > STALE_AFTER) return { skip: "too late to send" };
      return { send: true };

    case "review_reminder": {
      if (lead.status !== "completed") return { skip: "visit not completed" };
      if (lead.feedback === "problem") return { skip: "patient said something wasn't right" };
      if (lead.reviewOpenedAt) return { skip: "review link already opened" };
      const thanked = await store.messages.list({ leadId: lead.id, kinds: ["review"], limit: 5 });
      if (!thanked.some((m) => DELIVERED.includes(m.status))) return { skip: "no thank-you message was sent" };
      const thisWeek = await store.messages.countSince({ to: lead.phone, kind: ["recall", "review_reminder"], since: new Date(now.getTime() - 7 * DAY), statuses: DELIVERED });
      if (thisWeek > 0) return { skip: "weekly limit" };
      return { send: true };
    }

    case "recall": {
      if (!lead.remindersConsent) return { skip: "no consent to reminders" };
      if (lead.status !== "completed" || !lead.completedAt) return { skip: "visit not completed" };
      const visitedAt = lead.completedAt;
      const since = await store.leads.listByPhone(client.id, lead.phone);
      if (since.some((l) => l.id !== lead.id && l.createdAt > visitedAt && l.status !== "lost" && l.status !== "cancelled")) {
        return { skip: "booked again since" };
      }
      const thisWeek = await store.messages.countSince({ to: lead.phone, kind: ["recall", "review_reminder"], since: new Date(now.getTime() - 7 * DAY), statuses: DELIVERED });
      if (thisWeek > 0) return { later: new Date(now.getTime() + 7 * DAY), reason: "weekly limit" };
      const service = client.services.find((s) => s.id === lead.treatmentId);
      if (!service?.recallAfterDays) return { skip: "treatment has no recall gap" };
      return { send: true, recallDays: service.recallAfterDays };
    }
  }
}

function clientOrNull(id: string): ClientConfig | null {
  try {
    return getClient(id);
  } catch {
    return null;
  }
}

export async function dispatchDue(store: Store, options: DispatchOptions = {}): Promise<DispatchSummary> {
  const { now = new Date(), clientIds, leadId, quietHours = true, sandbox = false, limit = 500, budgetMs = 45_000 } = options;
  const started = Date.now();
  const summary: DispatchSummary = { sent: 0, skipped: 0, failed: 0, waiting: 0, byKind: {}, reasons: {} };
  const count = (reason: string) => (summary.reasons[reason] = (summary.reasons[reason] ?? 0) + 1);

  const rows = leadId
    ? (await store.scheduled.list({ leadId })).filter((r) => r.status === "queued" && r.dueAt <= now).sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    : await store.scheduled.due(now, { clientIds, limit });

  const recallsThisRun = new Map<string, number>();
  for (const row of rows) {
    if (Date.now() - started > budgetMs) {
      summary.waiting++;
      count("time limit for this run");
      continue;
    }
    const client = clientOrNull(row.clientId);
    if (!client) {
      if (await store.scheduled.claim(row.id, now)) await store.scheduled.finish(row.id, { status: "skipped", reason: "clinic not on this site" }, now);
      summary.skipped++;
      count("clinic not on this site");
      continue;
    }
    // A confirmation answers a request the patient just sent, so it goes at any hour.
    if (quietHours && row.kind !== "confirmation" && isQuietHours(client.timeZone, now)) {
      summary.waiting++;
      count("quiet hours (8pm to 8am)");
      continue;
    }
    if (row.kind === "recall" && (recallsThisRun.get(client.id) ?? 0) >= RECALL_DAILY_CAP) {
      summary.waiting++;
      count("daily recall limit");
      continue;
    }
    // Tries before this one. Read before claiming: claiming counts one more.
    const triesBefore = row.attempts;
    if (!(await store.scheduled.claim(row.id, now))) continue; // another run has it
    // The confirmation's first try happened before it was queued, so its queued tries are all retries.
    const retriesBefore = row.kind === "confirmation" ? triesBefore + 1 : triesBefore;
    const retryOrFail = async (retry: boolean, messageId: string | null) => {
      const at = retry ? nextRetryAt(retriesBefore, now) : null;
      if (at) {
        await store.scheduled.release(row.id, now, at);
        summary.waiting++;
        count("WhatsApp busy, trying again");
        return;
      }
      const reason = retry ? "WhatsApp still busy after 3 more tries" : "WhatsApp did not accept the message";
      await store.scheduled.finish(row.id, { status: "failed", reason, messageId }, now);
      summary.failed++;
      count(reason);
    };

    try {
      const lead = await store.leads.get(row.leadId);
      const decision = await decide(row, lead, client, store, now);
      if ("skip" in decision) {
        await store.scheduled.finish(row.id, { status: "skipped", reason: decision.skip }, now);
        summary.skipped++;
        count(decision.skip);
        continue;
      }
      if ("later" in decision) {
        await store.scheduled.release(row.id, now, decision.later);
        summary.waiting++;
        count(decision.reason);
        continue;
      }
      let target = lead!;
      if (row.kind === "confirmation") {
        const env = sandbox || client.primaryChannel !== "whatsapp" ? null : whatsappEnv();
        if (!env) {
          await store.scheduled.finish(row.id, { status: "skipped", reason: "WhatsApp is not set up" }, now);
          summary.skipped++;
          count("WhatsApp is not set up");
          continue;
        }
        const outcome = await attemptConfirmation(client, target, store, env, () => now);
        if (!outcome.ok) {
          await retryOrFail(outcome.retry, null);
          continue;
        }
        await store.scheduled.finish(row.id, { status: "sent" }, now);
        summary.sent++;
        summary.byKind.confirmation = (summary.byKind.confirmation ?? 0) + 1;
        continue;
      }
      const kind = row.kind;
      if ((kind === "review" || kind === "review_reminder") && !target.reviewCode) {
        const { randomCode } = await import("@/lib/leads/reference");
        target = (await store.leads.update(target.id, { reviewCode: randomCode(10) })) ?? target;
      }
      const message = visitMessage(kind, client, target, now, { recallDays: decision.recallDays });
      // [DEMO DATA] patients seeded for the front-desk demo have made-up numbers: never send to them.
      const recordOnly = sandbox || isDemoSeed(target);
      const sent = await deliverTemplate(client, target, store, { ...message, kind }, { now, sandbox: recordOnly });
      if (sent.status === "failed") {
        await retryOrFail(sent.retry === true, sent.id);
        continue;
      }
      await store.scheduled.finish(row.id, { status: "sent", messageId: sent.id }, now);
      summary.sent++;
      summary.byKind[row.kind] = (summary.byKind[row.kind] ?? 0) + 1;
      if (row.kind === "recall") recallsThisRun.set(client.id, (recallsThisRun.get(client.id) ?? 0) + 1);
    } catch (error) {
      // Leave it for the next run rather than lose it.
      await store.scheduled.release(row.id, now);
      summary.failed++;
      count("error, will try again");
      logFailure("followup", `${row.kind} message`, error);
    }
  }
  return summary;
}
