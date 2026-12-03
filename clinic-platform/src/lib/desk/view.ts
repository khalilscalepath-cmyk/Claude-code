/**
 * What the front-desk screen shows: five numbers for this month and every booking for
 * Today, Coming up and Recent, each with the one button the front desk needs next.
 * Full names and numbers are shown here (the front desk calls patients); they never go to logs.
 */
import type { ClientConfig } from "@/config/client.config";
import { UNDO_MS } from "@/lib/followup/actions";
import { DELIVERED, DEMO_SEED_SOURCE, isDemoSeed } from "@/lib/followup/dispatch";
import type { Lead, LeadStatus, Message, MessageKind, ScheduledMessage, Store } from "@/lib/leads/types";
import { appointmentText } from "@/lib/messaging/visit-templates";
import { whenText } from "@/lib/messaging/templates";
import { formatPhone } from "@/lib/phone";
import { addDays, formatDate, toMinutes, weekdayOf } from "@/lib/schedule";
import { telLink, whatsappLink } from "@/lib/whatsapp";
import { localParts, monthWindows, startOfDay } from "@/lib/zoned";

export type RowAction = "confirm" | "complete" | "undo" | "book_again" | "no_show" | "change" | "cancel";

export interface DeskRow {
  id: string;
  reference: string;
  name: string;
  phone: string;
  phoneDisplay: string;
  callUrl: string;
  whatsappUrl: string;
  treatmentId: string;
  treatment: string;
  status: LeadStatus;
  /** A request that still needs a time. */
  isRequest: boolean;
  createdAt: string;
  /** "Fri 4 Dec, morning (8am–12pm)", what the patient asked for. */
  requested: string;
  requestedDate: string;
  requestedWindow: Lead["preferredWindow"];
  /** The patient agreed to messages about this visit. */
  consent: boolean;
  appointment: { at: string; date: string; day: string; time: string; minutes: number } | null;
  /** One short line about where things stand, e.g. "Reminder goes Thu morning". */
  note: string;
  /** Extra facts shown as quiet text: "Referred by Amaka Obi", "Added at the desk". */
  tags: string[];
  /** A message that didn't reach anyone and needs a call, e.g. "WhatsApp didn't go through. Call them." */
  alert: string | null;
  /**
   * When the booking's status last changed (ISO), or null. Sent back with every action, so a
   * second device acting on an old view gets "Already done on another device".
   */
  version: string | null;
  /** Undo is possible until this time (ISO), for 1 minute after Visit completed or Didn't come. */
  undoUntil: string | null;
  primary: RowAction | null;
  menu: RowAction[];
}

export interface DeskMetrics {
  monthLabel: string;
  /** "November": what "the same days last month" refers to. */
  previousLabel: string;
  bookings: { value: number; previous: number };
  replySeconds: number | null;
  confirmed: { value: number; today: number };
  recalled: { value: number; bookedAgain: number };
  reviews: { value: number; opened: number };
}

export interface DeskDay {
  date: string;
  label: string;
  /** Opening and closing time, minutes after midnight (clinic time). */
  open: number;
  close: number;
}

export interface DeskOverview {
  now: string;
  today: string;
  todayLabel: string;
  /** Open days for the day pickers (Confirm, Change time, Add a visit). */
  days: DeskDay[];
  metrics: DeskMetrics;
  feed: { today: DeskRow[]; upcoming: DeskRow[]; recent: DeskRow[] };
}

const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const SOURCE_TAG: Record<string, string> = { desk: "Added at the desk", referral: "Referral" };

/** Messages where a call is the fallback when WhatsApp fails (SOPs 2 and 3). */
const CALL_IF_FAILED: MessageKind[] = ["confirmation", "booked", "reminder", "no_show"];
export const WHATSAPP_FAILED = "WhatsApp didn't go through. Call them.";
export const MANAGER_EMAIL_FAILED = "The email to the manager didn't go through. Tell the manager to call them.";

/**
 * Did the last message to this patient fail for good? Shown on the row until a later message
 * goes through. Nothing is shown while another try is still queued.
 */
export function deliveryAlert(lead: Lead, rows: ScheduledMessage[], messages: Message[]): string | null {
  if (lead.status === "lost" || lead.status === "cancelled") return null;
  const feedbackAt = lead.feedbackAt;
  if (lead.feedback === "problem" && feedbackAt && messages.some((m) => m.kind === "clinic_alert" && m.status === "failed" && m.createdAt >= feedbackAt)) {
    return MANAGER_EMAIL_FAILED;
  }
  const last = messages
    .filter((m) => m.direction === "out" && m.channel !== "email" && m.status !== "skipped")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  if (!last || last.status !== "failed" || !CALL_IF_FAILED.includes(last.kind)) return null;
  const tryingAgain = rows.some((r) => r.kind === last.kind && (r.status === "queued" || r.status === "sending"));
  return tryingAgain ? null : WHATSAPP_FAILED;
}

function sourceTag(lead: Lead): string | null {
  // [DEMO DATA] seeds carry their pretend source after "demo_seed_".
  const source = isDemoSeed(lead) ? lead.source.slice(DEMO_SEED_SOURCE.length + 1) : lead.source;
  if (!source || source === "website") return null;
  return SOURCE_TAG[source] ?? source.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** "morning", or "Thu morning" for another day. */
function dayMorning(client: ClientConfig, at: Date, today: string): string {
  const date = localParts(at, client.timeZone).date;
  if (date === today) return "this morning";
  if (date === addDays(today, 1)) return "tomorrow morning";
  return `${formatDate(date, client.locale).split(/[ ,]/)[0]} morning`;
}

function rowFor(
  client: ClientConfig,
  lead: Lead,
  rows: ScheduledMessage[],
  messages: Message[],
  referrer: Lead | null,
  now: Date,
  today: string,
): DeskRow {
  const appt = lead.appointmentAt ? { ...appointmentText(client, lead.appointmentAt), at: lead.appointmentAt.toISOString(), minutes: localParts(lead.appointmentAt, client.timeZone).minutes } : null;
  const queued = (kind: ScheduledMessage["kind"]) => rows.find((r) => r.kind === kind && r.status === "queued");
  const done = (kind: ScheduledMessage["kind"]) => rows.find((r) => r.kind === kind && r.status === "sent");
  const changed = lead.statusChangedAt?.getTime() ?? 0;
  const undoOpen = (lead.status === "completed" || lead.status === "no_show") && now.getTime() - changed < UNDO_MS && !done("review") && !done("no_show");
  const isRequest = lead.status === "new" || lead.status === "contacted";
  const onOrBeforeToday = appt ? appt.date <= today : false;

  let note = "";
  let primary: RowAction | null = null;
  let menu: RowAction[] = [];
  const tags: string[] = [];

  switch (lead.status) {
    case "new":
    case "contacted":
      note = `Asked for ${whenText(client, lead)}`;
      primary = "confirm";
      menu = ["cancel"];
      break;
    case "booked": {
      const reminder = queued("reminder");
      if (!lead.consent) note = "No messages: the patient didn't agree to them";
      else if (lead.patientConfirmedAt) note = "Said they'll be there";
      else if (reminder) note = `Reminder goes ${dayMorning(client, reminder.dueAt, today)}`;
      else if (done("reminder")) note = "Reminder sent";
      else if (done("booked") || queued("booked")) note = queued("booked") ? "Booked message going out" : "Booked message sent";
      else note = "Confirmed";
      if (onOrBeforeToday) {
        primary = "complete";
        menu = ["no_show", "change", "cancel"];
      } else {
        menu = ["change", "cancel"];
      }
      break;
    }
    case "completed": {
      if (undoOpen) {
        primary = "undo";
        note = lead.consent ? "Thank-you message goes in a minute" : "Visit completed";
      } else if (!lead.consent) note = "Visit completed. No messages: the patient didn't agree to them";
      else if (lead.feedback === "problem") note = "Said something wasn't right: manager to call";
      else if (lead.reviewOpenedAt) note = "Opened the review link";
      else if (lead.feedback === "great") note = "Said it was great: referral link sent";
      else if (done("review")) note = "Thank-you and review link sent";
      else if (queued("review")) note = "Thank-you message going out";
      else note = "Visit completed";
      if (queued("recall")) tags.push(`Recall due ${formatDate(localParts(queued("recall")!.dueAt, client.timeZone).date, client.locale)}`);
      break;
    }
    case "no_show":
      if (undoOpen) {
        primary = "undo";
        note = lead.consent ? "Missed-visit message goes in a minute" : "Didn't come";
      } else {
        primary = "book_again";
        note = done("no_show") ? "Didn't come: message sent with two new days" : "Didn't come";
      }
      menu = undoOpen ? [] : ["cancel"];
      break;
    case "cancelled":
      note = "Cancelled";
      break;
    case "lost":
      note = "Request closed";
      break;
  }
  if (referrer) tags.push(`Referred by ${referrer.name}`);
  const source = sourceTag(lead);
  if (source && !(source === "Referral" && referrer)) tags.push(source);

  return {
    id: lead.id,
    reference: lead.reference,
    name: lead.name,
    phone: lead.phone,
    phoneDisplay: formatPhone(lead.phone),
    callUrl: telLink(lead.phone),
    whatsappUrl: whatsappLink(lead.phone),
    treatmentId: lead.treatmentId,
    treatment: lead.treatmentName,
    status: lead.status,
    isRequest,
    createdAt: lead.createdAt.toISOString(),
    requested: whenText(client, lead),
    requestedDate: lead.preferredDate,
    requestedWindow: lead.preferredWindow,
    consent: lead.consent,
    appointment: appt,
    note,
    tags,
    alert: deliveryAlert(lead, rows, messages),
    version: lead.statusChangedAt?.toISOString() ?? null,
    undoUntil: undoOpen ? new Date(changed + UNDO_MS).toISOString() : null,
    primary,
    menu,
  };
}

export async function deskMetrics(store: Store, client: ClientConfig, now: Date): Promise<DeskMetrics> {
  const { start, prevStart, prevEnd, monthLabel } = monthWindows(client.timeZone, now);
  const leads = await store.leads.list({ clientId: client.id, since: prevStart, limit: 5000 });
  const thisMonth = leads.filter((l) => l.createdAt >= start && l.createdAt <= now);
  const today = localParts(now, client.timeZone).date;

  const messages = (await store.messages.list({ clientId: client.id, since: start, kinds: ["recall", "review"], limit: 5000 })).filter((m) =>
    DELIVERED.includes(m.status),
  );
  const recalls = messages.filter((m) => m.kind === "recall");
  const reviews = messages.filter((m) => m.kind === "review");
  const bookedAgain = recalls.filter((m) => leads.some((l) => l.phone === m.to && l.createdAt > m.createdAt && l.status !== "lost" && l.status !== "cancelled")).length;
  const reviewLeadIds = [...new Set(reviews.map((m) => m.leadId).filter((id): id is string => Boolean(id)))];
  const known = new Map(leads.map((l) => [l.id, l]));
  let opened = 0;
  for (const id of reviewLeadIds) {
    const lead = known.get(id) ?? (await store.leads.get(id));
    if (lead?.reviewOpenedAt) opened++;
  }

  return {
    monthLabel,
    previousLabel: new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: client.timeZone }).format(prevStart),
    bookings: { value: thisMonth.length, previous: leads.filter((l) => l.createdAt >= prevStart && l.createdAt < prevEnd).length },
    replySeconds: median(thisMonth.map((l) => l.responseSeconds).filter((s): s is number => s !== null)),
    confirmed: {
      value: leads.filter((l) => l.confirmedAt && l.confirmedAt >= start && l.confirmedAt <= now).length,
      today: leads.filter((l) => l.appointmentAt && (l.status === "booked" || l.status === "completed") && localParts(l.appointmentAt, client.timeZone).date === today).length,
    },
    recalled: { value: recalls.length, bookedAgain },
    reviews: { value: reviews.length, opened },
  };
}

export async function deskOverview(store: Store, client: ClientConfig, now: Date): Promise<DeskOverview> {
  const today = localParts(now, client.timeZone).date;
  const startToday = startOfDay(today, client.timeZone);
  const startTomorrow = startOfDay(addDays(today, 1), client.timeZone);
  const leads = await store.leads.forDesk({
    clientId: client.id,
    since: new Date(now.getTime() - 7 * 86_400_000),
    from: new Date(startToday.getTime() - 7 * 86_400_000),
    to: startOfDay(addDays(today, 30), client.timeZone),
  });
  const scheduled = await store.scheduled.list({ leadIds: leads.map((l) => l.id), limit: 5000 });
  const byLead = new Map<string, ScheduledMessage[]>();
  for (const row of scheduled) byLead.set(row.leadId, [...(byLead.get(row.leadId) ?? []), row]);
  // Messages from the last 45 days cover every booking on the screen (30 days ahead, a week back).
  const ids = new Set(leads.map((l) => l.id));
  const messagesByLead = new Map<string, Message[]>();
  for (const m of await store.messages.list({ clientId: client.id, since: new Date(now.getTime() - 45 * 86_400_000), limit: 5000 })) {
    if (m.leadId && ids.has(m.leadId)) messagesByLead.set(m.leadId, [...(messagesByLead.get(m.leadId) ?? []), m]);
  }
  const referrers = new Map<string, Lead | null>();
  for (const id of new Set(leads.map((l) => l.referredByLeadId).filter((x): x is string => Boolean(x)))) {
    referrers.set(id, await store.leads.get(id));
  }
  const view = (l: Lead) =>
    rowFor(client, l, byLead.get(l.id) ?? [], messagesByLead.get(l.id) ?? [], l.referredByLeadId ? referrers.get(l.referredByLeadId) ?? null : null, now, today);

  const isRequest = (l: Lead) => l.status === "new" || l.status === "contacted";
  const apptToday = (l: Lead) => l.appointmentAt !== null && l.appointmentAt >= startToday && l.appointmentAt < startTomorrow;
  const todayRows = leads
    .filter((l) => isRequest(l) || (apptToday(l) && l.status !== "lost"))
    .sort((a, b) => {
      if (isRequest(a) !== isRequest(b)) return isRequest(a) ? -1 : 1;
      if (isRequest(a)) return a.createdAt.getTime() - b.createdAt.getTime();
      return (a.appointmentAt?.getTime() ?? 0) - (b.appointmentAt?.getTime() ?? 0);
    });
  const upcoming = leads
    .filter((l) => l.status === "booked" && l.appointmentAt !== null && l.appointmentAt >= startTomorrow)
    .sort((a, b) => a.appointmentAt!.getTime() - b.appointmentAt!.getTime());
  const shown = new Set([...todayRows, ...upcoming].map((l) => l.id));
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const recent = leads
    .filter((l) => !shown.has(l.id))
    .filter((l) => (l.statusChangedAt ?? l.createdAt) >= weekAgo || (l.appointmentAt !== null && l.appointmentAt >= weekAgo && l.appointmentAt < startToday))
    .sort((a, b) => (b.statusChangedAt ?? b.createdAt).getTime() - (a.statusChangedAt ?? a.createdAt).getTime())
    .slice(0, 40);

  return {
    now: now.toISOString(),
    today,
    todayLabel: formatDate(today, client.locale),
    days: openDays(client, today),
    metrics: await deskMetrics(store, client, now),
    feed: { today: todayRows.map(view), upcoming: upcoming.map(view), recent: recent.map(view) },
  };
}

/** The clinic's next open days with their hours, for the day and time pickers on the desk. */
export function openDays(client: ClientConfig, today: string, count = 14): DeskDay[] {
  const days: DeskDay[] = [];
  for (let i = 0; i < 60 && days.length < count; i++) {
    const date = addDays(today, i);
    const h = client.hours[weekdayOf(date)];
    if (!h) continue;
    days.push({ date, label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : formatDate(date, client.locale), open: toMinutes(h.open), close: toMinutes(h.close) });
  }
  return days;
}
