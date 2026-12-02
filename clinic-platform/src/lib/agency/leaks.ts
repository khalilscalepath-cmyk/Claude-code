/**
 * Turns a leak audit into plain findings with a ₦-a-month estimate. Everything here can end
 * up in the report a clinic owner reads, so the copy guard checks this file: outcomes only.
 * Every ₦ figure comes from the audit's own numbers (Assumptions), shown next to the total.
 */
import { formatMoney } from "@/lib/money";
import type { Assumptions, AuditData } from "./types";

export type LeakId = "whatsapp" | "calls" | "after_hours" | "recall" | "booking" | "reviews";

export interface Leak {
  id: LeakId;
  title: string;
  /** What we saw, one line each. */
  evidence: string[];
  /** What changes for the clinic, in outcome words. */
  fix: string;
  /** ₦ a month, rounded to the nearest ₦1,000; null when it isn't counted in the total. */
  monthly: number | null;
  /** How the figure was worked out, for the numbers table. */
  working: string | null;
}

const TZ = "Africa/Lagos";

/** "Tue 1 Dec at 2:14pm" in Abuja time. */
export function whenLabel(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ })
    .format(d)
    .replace(" ", "")
    .toLowerCase();
  return `${day} at ${time}`;
}

/** "45 min", "3 h 12 min", "2 days" */
export function durationLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  if (m < 48 * 60) {
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return rest ? `${h} h ${rest} min` : `${h} h`;
  }
  return `${Math.round(m / (24 * 60))} days`;
}

/** Minutes from our WhatsApp enquiry to their reply, or null if unknown / no reply. */
export function replyMinutes(audit: AuditData): number | null {
  const { sentAt, repliedAt } = audit.whatsapp;
  if (!sentAt || !repliedAt) return null;
  return (new Date(repliedAt).getTime() - new Date(sentAt).getTime()) / 60_000;
}

/** Share of enquiries lost for a given wait (null = never answered). */
export function lostShare(minutes: number | null, a: Assumptions): number {
  if (minutes === null) return a.noReplyLoss;
  if (minutes > 60) return a.slowReplyLoss;
  if (minutes > 5) return a.slowReplyLoss / 2;
  return 0;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const naira = (n: number) => formatMoney(n, "NGN");
const round1000 = (n: number) => Math.round(n / 1000) * 1000;

export function computeLeaks(audit: AuditData): { leaks: Leak[]; total: number } {
  const a = audit.assumptions;
  const leaks: Leak[] = [];

  // 1. WhatsApp enquiries answered slowly or not at all.
  const minutes = replyMinutes(audit);
  if (audit.whatsapp.sentAt && (audit.whatsapp.noReply || (minutes !== null && minutes > 5))) {
    const share = lostShare(audit.whatsapp.noReply ? null : minutes, a);
    const monthly = round1000(a.whatsappEnquiries * share * a.bookingRate * a.firstVisitValue);
    leaks.push({
      id: "whatsapp",
      title: audit.whatsapp.noReply ? "WhatsApp enquiries go unanswered" : "Slow replies to WhatsApp enquiries",
      evidence: [
        `We sent a WhatsApp enquiry on ${whenLabel(audit.whatsapp.sentAt)}.`,
        audit.whatsapp.noReply ? "No reply came within 24 hours." : `The reply came ${durationLabel(minutes ?? 0)} later.`,
      ],
      fix: "Every new enquiry gets a reply within seconds, day and night, with your prices and a link to book. Your front desk takes it from there.",
      monthly,
      working: `${a.whatsappEnquiries} enquiries × ${pct(share)} lost × ${pct(a.bookingRate)} who book × ${naira(a.firstVisitValue)}`,
    });
  }

  // 2. Calls in opening hours that nobody answers.
  const call = audit.callInHours;
  if (call.result === "missed" || (call.result === "called_back" && (call.callbackMinutes ?? 0) > 5)) {
    const wait = call.result === "missed" ? null : call.callbackMinutes;
    const share = a.missedCallShare * lostShare(wait, a);
    const monthly = round1000(a.calls * share * a.bookingRate * a.firstVisitValue);
    leaks.push({
      id: "calls",
      title: "Missed calls in opening hours",
      evidence: [
        call.result === "missed"
          ? "We called during opening hours. Nobody answered and nobody called back."
          : `We called during opening hours. Nobody answered; the call back came ${durationLabel(wait ?? 0)} later.`,
      ],
      fix: "A caller who can't get through gets a WhatsApp message within a minute with a link to book, so they don't ring the next clinic.",
      monthly,
      working: `${a.calls} calls × ${pct(a.missedCallShare)} missed × ${pct(lostShare(wait, a))} lost × ${pct(a.bookingRate)} who book × ${naira(a.firstVisitValue)}`,
    });
  }

  // 3. Calls after closing.
  if (audit.callAfterHours === "missed") {
    const monthly = round1000(a.calls * a.afterHoursShare * a.noReplyLoss * a.bookingRate * a.firstVisitValue);
    leaks.push({
      id: "after_hours",
      title: "Nobody answers after closing",
      evidence: ["We called after closing time. Nobody answered and there was no message to say what to do next."],
      fix: "After-hours callers and messages get an answer straight away and can book for the next free day.",
      monthly,
      working: `${a.calls} calls × ${pct(a.afterHoursShare)} after closing × ${pct(a.noReplyLoss)} lost × ${pct(a.bookingRate)} who book × ${naira(a.firstVisitValue)}`,
    });
  }

  // 4. No reminders when a check-up or treatment is due.
  if (audit.checks.recall === "no") {
    const monthly = round1000((a.activePatients / 12) * a.recallReturnShare * a.recallVisitValue);
    leaks.push({
      id: "recall",
      title: "Past patients aren't reminded to come back",
      evidence: ["Patients aren't reminded when their next check-up or treatment is due."],
      fix: "Patients who are due get a friendly WhatsApp reminder with a link to book, and the diary fills from people who already trust you.",
      monthly,
      working: `${a.activePatients} patients a year ÷ 12 × ${pct(a.recallReturnShare)} who come back × ${naira(a.recallVisitValue)}`,
    });
  }

  // 5. Booking from a phone (not counted: those visitors are inside the enquiry numbers).
  const booking: string[] = [];
  if (audit.checks.onlineBooking === "no") booking.push("There's no way to book a visit from your website.");
  if (audit.checks.mobileSite === "no") booking.push("Your website is hard to use on a phone.");
  if (audit.checks.instantConfirmation === "no") booking.push("A booking request isn't confirmed straight away.");
  if (booking.length) {
    leaks.push({
      id: "booking",
      title: "Booking takes too many steps",
      evidence: booking,
      fix: "A fast booking page with your offer at the top: treatment, day and time in three taps, confirmed on WhatsApp within seconds.",
      monthly: null,
      working: null,
    });
  }

  // 6. Google reviews (not counted in ₦, but it decides who new patients pick).
  const reviews: string[] = [];
  const g = audit.google;
  const rated = g.competitors.filter((c) => c.reviews !== null);
  if (g.reviews !== null && rated.length) {
    const avgReviews = Math.round(rated.reduce((s, c) => s + (c.reviews ?? 0), 0) / rated.length);
    const ratings = rated.filter((c) => c.rating !== null);
    const avgRating = ratings.length ? ratings.reduce((s, c) => s + (c.rating ?? 0), 0) / ratings.length : null;
    if (g.reviews < avgReviews || (g.rating !== null && avgRating !== null && g.rating < avgRating)) {
      const yours = g.rating !== null ? `${g.reviews} Google reviews (${g.rating.toFixed(1)} stars)` : `${g.reviews} Google reviews`;
      const theirs = avgRating !== null ? `${avgReviews} reviews (${avgRating.toFixed(1)} stars)` : `${avgReviews} reviews`;
      reviews.push(`You have ${yours}. The ${rated.length === 1 ? "nearest clinic has" : `${rated.length} nearest clinics average`} ${theirs}.`);
    }
  }
  if (audit.checks.reviewRequests === "no") reviews.push("Patients aren't asked for a review after their visit.");
  if (audit.checks.reviewsAnswered === "no") reviews.push("Google reviews go unanswered.");
  if (reviews.length) {
    leaks.push({
      id: "reviews",
      title: "Fewer reviews than the clinics nearby",
      evidence: reviews,
      fix: "After each visit, happy patients get your review link on WhatsApp, and the ones who loved it are asked to refer a friend.",
      monthly: null,
      working: null,
    });
  }

  leaks.sort((x, y) => (y.monthly ?? -1) - (x.monthly ?? -1));
  const total = leaks.reduce((sum, l) => sum + (l.monthly ?? 0), 0);
  return { leaks, total };
}

/** The report as a WhatsApp message the agency can paste. */
export function reportText(clinicName: string, audit: AuditData): string {
  const { leaks, total } = computeLeaks(audit);
  if (!leaks.length) return `${clinicName}: we didn't find any gaps in how new patients are answered. Well done.`;
  const lines = [`*What we found at ${clinicName}*`, ""];
  leaks.forEach((l, i) => {
    lines.push(`${i + 1}. *${l.title}*${l.monthly ? ` (about ${naira(l.monthly)} a month)` : ""}`);
    for (const e of l.evidence) lines.push(`   ${e}`);
    lines.push(`   The fix: ${l.fix}`);
    lines.push("");
  });
  if (total) lines.push(`Estimated total: about ${naira(total)} a month. This is an estimate from the numbers we used, not your accounts.`);
  return lines.join("\n").trim();
}

/** How each number behind the estimate is described, and how it's entered. */
export const ASSUMPTION_FIELDS: { key: keyof Assumptions; label: string; kind: "count" | "share" | "naira" }[] = [
  { key: "whatsappEnquiries", label: "New-patient WhatsApp enquiries a month", kind: "count" },
  { key: "calls", label: "New-patient phone calls a month", kind: "count" },
  { key: "bookingRate", label: "Enquiries that book when answered quickly", kind: "share" },
  { key: "firstVisitValue", label: "Value of a first visit", kind: "naira" },
  { key: "slowReplyLoss", label: "Enquiries lost when the reply takes over an hour (half that for 5 to 60 minutes)", kind: "share" },
  { key: "noReplyLoss", label: "Enquiries lost when nobody replies", kind: "share" },
  { key: "missedCallShare", label: "Calls in opening hours that go unanswered", kind: "share" },
  { key: "afterHoursShare", label: "Calls that come after closing", kind: "share" },
  { key: "activePatients", label: "Patients seen in a year", kind: "count" },
  { key: "recallReturnShare", label: "Past patients who book again when reminded", kind: "share" },
  { key: "recallVisitValue", label: "Value of a return visit", kind: "naira" },
];

export function assumptionValue(kind: "count" | "share" | "naira", value: number): string {
  if (kind === "share") return pct(value);
  if (kind === "naira") return naira(value);
  return new Intl.NumberFormat("en-NG").format(value);
}
