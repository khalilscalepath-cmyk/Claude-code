/**
 * What the front desk can do to a booking on /desk, and what each tap queues (SOPs 2–4).
 * Every message goes through scheduled_messages, so dispatchDue sends it, checks it once more
 * first, and never sends it twice.
 */
import type { ClientConfig } from "@/config/client.config";
import { makeReference } from "@/lib/leads/reference";
import type { Lead, LeadPatch, ScheduledKind, Store } from "@/lib/leads/types";
import type { TimeWindowId } from "@/lib/schedule";
import { localParts, morningOf, zonedTime } from "@/lib/zoned";

/** Time to tap Undo after Visit completed or Didn't come, before anything is sent. */
export const UNDO_MS = 60_000;
/** A little extra so the send never starts before the Undo button has gone. */
export const SEND_DELAY_MS = UNDO_MS + 2_000;

export interface Slot {
  /** Clinic-local "YYYY-MM-DD" */
  date: string;
  /** Minutes after midnight, clinic time (570 = 9:30am) */
  minutes: number;
}

export type ActionResult =
  | {
      ok: true;
      lead: Lead;
      /** Send what's due for this booking now (e.g. the booked message). */
      sendNow: boolean;
      /** Send what's due for this booking after this many ms (after the Undo window). */
      sendAfterMs?: number;
    }
  | {
      ok: false;
      status: 400 | 404 | 409;
      error: string;
      /** The booking is no longer in the state this action needs: someone else got there first. */
      conflict?: boolean;
    };

// A 409 here means the booking changed under us (another device, the visit-completed link).
const fail = (status: 400 | 404 | 409, error: string): ActionResult => ({ ok: false, status, error, conflict: status === 409 });
const TOO_LATE: ActionResult = { ok: false, status: 409, error: "Too late to undo. The message has gone to the patient." };

async function load(store: Store, client: ClientConfig, leadId: string): Promise<Lead | null> {
  const lead = await store.leads.get(leadId);
  return lead && lead.clientId === client.id ? lead : null;
}

export function slotTime(client: ClientConfig, slot: Slot): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(slot.date) || !Number.isInteger(slot.minutes) || slot.minutes < 0 || slot.minutes >= 24 * 60) return null;
  const at = zonedTime(slot.date, slot.minutes, client.timeZone);
  return Number.isNaN(at.getTime()) ? null : at;
}

function windowFor(minutes: number): TimeWindowId {
  return minutes < 12 * 60 ? "morning" : minutes < 16 * 60 ? "afternoon" : "evening";
}

/** Queue the booked message and, when there's time for it, the day-before reminder. */
async function queueAppointment(store: Store, client: ClientConfig, lead: Lead, now: Date, { booked = true } = {}) {
  if (!lead.appointmentAt) return;
  const iso = lead.appointmentAt.toISOString();
  const base = { clientId: client.id, leadId: lead.id, appointmentAt: lead.appointmentAt };
  if (booked) await store.scheduled.enqueue({ ...base, kind: "booked", dueAt: now, dedupeKey: `${lead.id}:booked:${iso}` });
  const reminderAt = morningOf(localParts(lead.appointmentAt, client.timeZone).date, -1, client.timeZone);
  if (reminderAt > now) await store.scheduled.enqueue({ ...base, kind: "reminder", dueAt: reminderAt, dedupeKey: `${lead.id}:reminder:${iso}` });
}

async function setTime(store: Store, client: ClientConfig, lead: Lead, slot: Slot, now: Date, patch: LeadPatch): Promise<ActionResult> {
  const at = slotTime(client, slot);
  if (!at) return fail(400, "Pick a day and time");
  if (at <= now) return fail(400, "That time has passed. Pick a later one.");
  await store.scheduled.cancel(lead.id, ["booked", "reminder", "no_show"], now);
  const updated = await store.leads.update(lead.id, {
    ...patch,
    status: "booked",
    appointmentAt: at,
    confirmedAt: lead.confirmedAt ?? now,
    statusChangedAt: now,
    patientConfirmedAt: null,
  });
  if (!updated) return fail(404, "Booking not found");
  await queueAppointment(store, client, updated, now);
  return { ok: true, lead: updated, sendNow: true };
}

/** New request → booked at an exact time. Sends template B. */
export async function confirmBooking(store: Store, client: ClientConfig, leadId: string, slot: Slot, now = new Date()): Promise<ActionResult> {
  const lead = await load(store, client, leadId);
  if (!lead) return fail(404, "Booking not found");
  if (lead.status !== "new" && lead.status !== "contacted") return fail(409, "This booking is already confirmed");
  return setTime(store, client, lead, slot, now, {});
}

/** Move a confirmed booking (or re-book a missed one). Sends template B with the new time. */
export async function changeTime(store: Store, client: ClientConfig, leadId: string, slot: Slot, now = new Date()): Promise<ActionResult> {
  const lead = await load(store, client, leadId);
  if (!lead) return fail(404, "Booking not found");
  if (lead.status !== "booked" && lead.status !== "no_show") return fail(409, "Only confirmed or missed bookings can be moved");
  return setTime(store, client, lead, slot, now, {});
}

/** Visit completed: thank-you and review after the Undo window, review reminder on day 3, recall if they agreed. */
export async function markVisitCompleted(
  store: Store,
  client: ClientConfig,
  leadId: string,
  now = new Date(),
  { delayMs = SEND_DELAY_MS }: { delayMs?: number } = {},
): Promise<ActionResult> {
  const lead = await load(store, client, leadId);
  if (!lead) return fail(404, "Booking not found");
  if (lead.status === "completed") return fail(409, "This visit is already marked completed");
  if (lead.status === "lost" || lead.status === "cancelled") return fail(409, "This booking was cancelled");
  const updated = await store.leads.update(lead.id, { status: "completed", completedAt: now, statusChangedAt: now });
  if (!updated) return fail(404, "Booking not found");
  await store.scheduled.cancel(lead.id, ["booked", "reminder", "no_show"], now);

  const today = localParts(now, client.timeZone).date;
  const appointmentDay = lead.appointmentAt ? localParts(lead.appointmentAt, client.timeZone).date : today;
  const visitDay = appointmentDay < today ? appointmentDay : today;
  const base = { clientId: client.id, leadId: lead.id };
  await store.scheduled.enqueue({ ...base, kind: "review", dueAt: new Date(now.getTime() + delayMs), dedupeKey: `${lead.id}:review` });
  await store.scheduled.enqueue({ ...base, kind: "review_reminder", dueAt: morningOf(today, 3, client.timeZone), dedupeKey: `${lead.id}:review_reminder` });
  const gap = client.services.find((s) => s.id === lead.treatmentId)?.recallAfterDays;
  if (gap && lead.remindersConsent) {
    await store.scheduled.enqueue({ ...base, kind: "recall", dueAt: morningOf(visitDay, gap, client.timeZone), dedupeKey: `${lead.id}:recall` });
  }
  return { ok: true, lead: updated, sendNow: delayMs === 0, sendAfterMs: delayMs || undefined };
}

/** Didn't come: template G with the next two open days, after the Undo window. */
export async function markNoShow(
  store: Store,
  client: ClientConfig,
  leadId: string,
  now = new Date(),
  { delayMs = SEND_DELAY_MS }: { delayMs?: number } = {},
): Promise<ActionResult> {
  const lead = await load(store, client, leadId);
  if (!lead) return fail(404, "Booking not found");
  if (lead.status !== "booked") return fail(409, "Only confirmed bookings can be marked as missed");
  const updated = await store.leads.update(lead.id, { status: "no_show", statusChangedAt: now });
  if (!updated) return fail(404, "Booking not found");
  await store.scheduled.cancel(lead.id, ["booked", "reminder"], now);
  await store.scheduled.enqueue({
    clientId: client.id,
    leadId: lead.id,
    kind: "no_show",
    dueAt: new Date(now.getTime() + delayMs),
    dedupeKey: `${lead.id}:no_show:${lead.appointmentAt?.toISOString() ?? "none"}`,
    appointmentAt: lead.appointmentAt,
  });
  return { ok: true, lead: updated, sendNow: delayMs === 0, sendAfterMs: delayMs || undefined };
}

const AFTER_VISIT: ScheduledKind[] = ["review", "review_reminder", "recall", "no_show"];

/** Undo Visit completed or Didn't come, within the minute and before anything has gone. */
export async function undoOutcome(store: Store, client: ClientConfig, leadId: string, now = new Date()): Promise<ActionResult> {
  const lead = await load(store, client, leadId);
  if (!lead) return fail(404, "Booking not found");
  if (lead.status !== "completed" && lead.status !== "no_show") return fail(409, "Nothing to undo");
  if (!lead.statusChangedAt || now.getTime() - lead.statusChangedAt.getTime() > UNDO_MS + 5_000) return TOO_LATE;
  const rows = await store.scheduled.list({ leadId: lead.id, kinds: ["review", "no_show"] });
  if (rows.some((r) => r.status === "sending" || r.status === "sent")) return TOO_LATE;
  await store.scheduled.cancel(lead.id, AFTER_VISIT, now);
  const updated = await store.leads.update(lead.id, {
    status: lead.appointmentAt ? "booked" : "new",
    completedAt: null,
    statusChangedAt: now,
  });
  if (!updated) return fail(404, "Booking not found");
  // Put the day-before reminder back if the appointment is still ahead.
  if (updated.status === "booked") await queueAppointment(store, client, updated, now, { booked: false });
  return { ok: true, lead: updated, sendNow: false };
}

/** Cancel: a request becomes "lost", a confirmed booking "cancelled". Nothing more is sent. */
export async function cancelBooking(store: Store, client: ClientConfig, leadId: string, now = new Date()): Promise<ActionResult> {
  const lead = await load(store, client, leadId);
  if (!lead) return fail(404, "Booking not found");
  if (lead.status === "completed") return fail(409, "A completed visit can't be cancelled");
  if (lead.status === "lost" || lead.status === "cancelled") return fail(409, "Already cancelled");
  await store.scheduled.cancel(lead.id, ["booked", "reminder", "no_show", "review", "review_reminder", "recall"], now);
  const updated = await store.leads.update(lead.id, {
    status: lead.status === "new" || lead.status === "contacted" ? "lost" : "cancelled",
    statusChangedAt: now,
  });
  if (!updated) return fail(404, "Booking not found");
  return { ok: true, lead: updated, sendNow: false };
}

export interface NewVisit {
  name: string;
  /** E.164 */
  phone: string;
  treatmentId: string;
  slot: Slot;
  /** "Agreed to messages about this visit" */
  consent: boolean;
  /** "Agreed to reminders" (recall) */
  remindersConsent: boolean;
}

/**
 * Add a visit booked by phone, DM or at the desk. The booked message goes out only when the
 * patient agreed to messages and the visit is on a later day (someone booking at the desk for
 * today doesn't need one).
 */
export async function addVisit(store: Store, client: ClientConfig, input: NewVisit, now = new Date()): Promise<ActionResult> {
  const service = client.services.find((s) => s.id === input.treatmentId);
  if (!service) return fail(400, "Choose a treatment");
  const at = slotTime(client, input.slot);
  if (!at) return fail(400, "Pick a day and time");
  const today = localParts(now, client.timeZone).date;
  if (input.slot.date < today) return fail(400, "Pick today or a later day");
  const lead = await store.leads.create({
    reference: makeReference(client.clinic.shortName),
    clientId: client.id,
    locationId: null,
    createdAt: now,
    source: "desk",
    landingPath: null,
    utm: null,
    treatmentId: service.id,
    treatmentName: service.name,
    preferredDate: input.slot.date,
    preferredWindow: windowFor(input.slot.minutes),
    voucherCode: null,
    name: input.name.trim(),
    phone: input.phone,
    channel: client.primaryChannel,
    consent: input.consent,
    consentAt: now,
    consentSource: "desk",
    remindersConsent: input.remindersConsent,
    remindersConsentAt: input.remindersConsent ? now : null,
    status: "booked",
    appointmentAt: at,
    confirmedAt: now,
    statusChangedAt: now,
  });
  if (input.consent) await queueAppointment(store, client, lead, now, { booked: input.slot.date > today });
  return { ok: true, lead, sendNow: input.consent && input.slot.date > today };
}
