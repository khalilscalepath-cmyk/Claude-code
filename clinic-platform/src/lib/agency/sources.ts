/**
 * Bookings by source (SOP 10): for each ad, tagged link, referral or the plain booking page,
 * how many booking requests came in this month and how many became confirmed visits.
 * Counts only: no names or numbers leave the store.
 */
import { getClient } from "@/config/client.config";
import { DEMO_SEED_SOURCE, isDemoSeed } from "@/lib/followup/dispatch";
import type { Lead, Store } from "@/lib/leads/types";
import { monthWindows } from "@/lib/zoned";

export interface SourceRow {
  /** "instagram (paid)", "Friend referral", "Booking page, no tag" */
  source: string;
  /** utm_campaign, e.g. "june-checkup", when the link had one. */
  campaign: string | null;
  bookings: number;
  /** The front desk confirmed a time (booked, came in or missed it). */
  confirmed: number;
  /** Marked Visit completed. */
  visited: number;
}

export interface SourcesReport {
  clientId: string;
  clinic: string;
  /** "December" */
  month: string;
  /** Clinic-local "YYYY-MM-DD" range shown in the heading. */
  from: string;
  to: string;
  rows: SourceRow[];
  total: Omit<SourceRow, "source" | "campaign">;
}

const LABEL: Record<string, string> = {
  website: "Booking page, no tag",
  referral: "Friend referral",
  desk: "Added at the desk",
};

export function sourceOf(lead: Pick<Lead, "source" | "utm">): { source: string; campaign: string | null } {
  const tag = (key: string) => lead.utm?.[key]?.trim().toLowerCase() || null;
  const utmSource = tag("source");
  if (utmSource) {
    const medium = tag("medium");
    return { source: medium ? `${utmSource} (${medium})` : utmSource, campaign: tag("campaign") };
  }
  // [DEMO DATA] seeds carry their pretend source after "demo_seed_".
  const raw = isDemoSeed(lead) ? lead.source.slice(DEMO_SEED_SOURCE.length + 1) || "website" : lead.source || "website";
  return { source: LABEL[raw] ?? raw.replace(/_/g, " "), campaign: null };
}

const CONFIRMED = new Set<Lead["status"]>(["booked", "completed", "no_show"]);

export async function bookingsBySource(store: Store, clientId: string, now: Date, which: "this" | "last" = "this"): Promise<SourcesReport> {
  const client = getClient(clientId);
  const { start, prevStart } = monthWindows(client.timeZone, now);
  const from = which === "this" ? start : prevStart;
  const to = which === "this" ? now : start;
  const leads = (await store.leads.list({ clientId, since: from, limit: 10_000 })).filter((l) => l.createdAt >= from && l.createdAt < to);

  const rows = new Map<string, SourceRow>();
  for (const lead of leads) {
    const { source, campaign } = sourceOf(lead);
    const key = `${source}\u0000${campaign ?? ""}`;
    const row = rows.get(key) ?? { source, campaign, bookings: 0, confirmed: 0, visited: 0 };
    row.bookings++;
    if (CONFIRMED.has(lead.status) || lead.confirmedAt) row.confirmed++;
    if (lead.status === "completed") row.visited++;
    rows.set(key, row);
  }
  const sorted = [...rows.values()].sort((a, b) => b.bookings - a.bookings || b.confirmed - a.confirmed || a.source.localeCompare(b.source));
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: client.timeZone }).format(d);
  return {
    clientId,
    clinic: client.clinic.name,
    month: new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: client.timeZone }).format(from),
    from: day(from),
    to: day(new Date(to.getTime() - 1)),
    rows: sorted,
    total: {
      bookings: leads.length,
      confirmed: sorted.reduce((n, r) => n + r.confirmed, 0),
      visited: sorted.reduce((n, r) => n + r.visited, 0),
    },
  };
}
