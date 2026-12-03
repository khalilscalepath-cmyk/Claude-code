/**
 * What the hub shows from the booking side: recent bookings on this deployment (the demo
 * pages during a sales call), the messages around them, reply times and which keys are set.
 * Phone numbers are masked and no key values ever leave the server.
 */
import { getBookableClientIds, getClient } from "@/config/client.config";
import { isDemoSeed } from "@/lib/followup/dispatch";
import { firstName } from "@/lib/messaging/templates";
import type { Lead, Message, Store } from "@/lib/leads/types";
import { addDays } from "@/lib/schedule";
import { agencyToday } from "./prospects";

/** "+234 803 ••• 4567" */
export function maskPhone(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  if (digits.length < 8) return "•••";
  const cc = digits.startsWith("234") ? "234" : digits.startsWith("1") ? "1" : digits.slice(0, 2);
  const rest = digits.slice(cc.length);
  return `+${cc} ${rest.slice(0, 3)} ••• ${rest.slice(-4)}`;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export interface SetupStatus {
  database: boolean;
  whatsapp: boolean;
  webhook: boolean;
  email: boolean;
  alertEmail: boolean;
  ipSalt: boolean;
  sessionSecret: boolean;
  deskSecret: boolean;
  deskPin: boolean;
  cron: boolean;
}

/** Which keys are set (true/false only). */
export function setupStatus(): SetupStatus {
  const has = (name: string) => Boolean(process.env[name]?.trim());
  return {
    database: has("DATABASE_URL"),
    whatsapp: has("WHATSAPP_TOKEN") && has("WHATSAPP_PHONE_NUMBER_ID"),
    webhook: has("WHATSAPP_APP_SECRET") && has("WHATSAPP_VERIFY_TOKEN"),
    email: has("RESEND_API_KEY"),
    alertEmail: has("CLINIC_ALERT_EMAIL"),
    ipSalt: has("IP_HASH_SALT"),
    sessionSecret: has("AGENCY_SESSION_SECRET"),
    deskSecret: has("DESK_SESSION_SECRET"),
    deskPin: (process.env.DESK_PIN?.trim().length ?? 0) >= 8,
    cron: (process.env.CRON_SECRET?.trim().length ?? 0) >= 16,
  };
}

function clinicName(clientId: string): string {
  try {
    return getClient(clientId).clinic.name;
  } catch {
    return clientId;
  }
}

export function leadView(lead: Lead) {
  return {
    id: lead.id,
    reference: lead.reference,
    clientId: lead.clientId,
    clinic: clinicName(lead.clientId),
    treatment: lead.treatmentName,
    preferredDate: lead.preferredDate,
    preferredWindow: lead.preferredWindow,
    firstName: firstName(lead.name),
    phone: maskPhone(lead.phone),
    source: lead.source,
    createdAt: lead.createdAt.toISOString(),
    responseSeconds: lead.responseSeconds,
  };
}

export function messageView(m: Message) {
  return {
    id: m.id,
    leadId: m.leadId,
    clientId: m.clientId,
    direction: m.direction,
    channel: m.channel,
    kind: m.kind,
    // Email alerts carry the patient's full details; the log only needs to show they went.
    body: m.kind === "clinic_alert" ? "New booking email to the front desk" : m.body,
    to: m.channel === "email" ? "front desk" : maskPhone(m.to),
    provider: m.provider,
    status: m.status,
    error: m.error,
    createdAt: m.createdAt.toISOString(),
  };
}

export async function activity(store: Store, now: Date = new Date()) {
  const clientIds = new Set(getBookableClientIds());
  const all = (await store.leads.list({ limit: 500 })).filter((l) => clientIds.has(l.clientId));
  // The front desk's [DEMO DATA] patients stay on /desk; the live log is for real demo bookings.
  const seeded = new Set(all.filter(isDemoSeed).map((l) => l.id));
  const leads = all.filter((l) => !seeded.has(l.id));
  const messages = (await store.messages.list({ limit: 120 }))
    .filter((m) => clientIds.has(m.clientId) && !(m.leadId && seeded.has(m.leadId)))
    .slice(0, 60);
  const weekStart = addDays(agencyToday(now), -6);
  const thisWeek = leads.filter((l) => agencyToday(l.createdAt) >= weekStart);
  const replies = thisWeek.map((l) => l.responseSeconds).filter((s): s is number => s !== null);
  return {
    storage: store.kind,
    leads: leads.slice(0, 30).map(leadView),
    messages: messages.map(messageView),
    stats: { weekBookings: thisWeek.length, medianReplySeconds: median(replies), repliesCounted: replies.length },
  };
}
