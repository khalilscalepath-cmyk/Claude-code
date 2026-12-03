/**
 * The messages after a booking is confirmed (SOPs 3 and 4): booked, day-before reminder,
 * missed visit, thank-you with the review button, review reminder, recall and referral.
 * Template bodies must match what Meta approved word for word (docs/whatsapp-templates.md).
 */
import type { ClientConfig } from "@/config/client.config";
import type { Lead, ScheduledKind } from "@/lib/leads/types";
import { formatPhone } from "@/lib/phone";
import { formatClock, formatDate, upcomingDays } from "@/lib/schedule";
import { whatsappLink } from "@/lib/whatsapp";
import { localParts } from "@/lib/zoned";
import { fillTemplate, firstName } from "./templates";

export type TemplateButton =
  | { type: "quick_reply"; id: ButtonId; label: string }
  | { type: "url"; label: string };

export interface VisitTemplate {
  kind: ScheduledKind;
  /** Environment variable that can rename the approved template, and the default name. */
  env: string;
  defaultName: string;
  category: "Utility" | "Marketing";
  body: string;
  buttons: TemplateButton[];
  /** What each {{n}} is, for the templates doc and Meta's sample values. */
  params: string[];
}

export type ButtonId =
  | "ATTEND_YES"
  | "FAQ_CHANGE"
  | "RECALL_YES"
  | "REMINDERS_STOP"
  | "FEEDBACK_GREAT"
  | "FEEDBACK_PROBLEM";

const REVIEW_BUTTON: TemplateButton = { type: "url", label: "Leave a Google review" };

export const VISIT_TEMPLATES: Record<ScheduledKind, VisitTemplate> = {
  booked: {
    kind: "booked",
    env: "WHATSAPP_TEMPLATE_BOOKED",
    defaultName: "booking_confirmed",
    category: "Utility",
    body: "You're booked for {{1}} on {{2}} at {{3}} at {{4}}, {{5}}. Directions: {{6}}. Reply here if you need to change anything.",
    buttons: [],
    params: ["treatment", "day", "time", "clinic name", "address", "maps link"],
  },
  reminder: {
    kind: "reminder",
    env: "WHATSAPP_TEMPLATE_REMINDER",
    defaultName: "appointment_reminder",
    category: "Utility",
    body: "Hi {{1}}, a reminder that you're booked at {{2}} tomorrow at {{3}} for {{4}}. Tap a button below to let us know.",
    buttons: [
      { type: "quick_reply", id: "ATTEND_YES", label: "I'll be there" },
      { type: "quick_reply", id: "FAQ_CHANGE", label: "Change time" },
    ],
    params: ["first name", "clinic name", "time", "treatment"],
  },
  no_show: {
    kind: "no_show",
    env: "WHATSAPP_TEMPLATE_NO_SHOW",
    defaultName: "missed_visit",
    category: "Utility",
    body: "Hi {{1}}, we missed you at {{2}} on {{3}}. No problem, these things happen. Would {{4}} or {{5}} work instead? Reply here and we'll book it.",
    buttons: [],
    params: ["first name", "clinic name", "appointment day", "next open day", "the open day after"],
  },
  review: {
    kind: "review",
    env: "WHATSAPP_TEMPLATE_REVIEW",
    defaultName: "visit_thank_you",
    category: "Utility",
    body: "Thank you for visiting {{1}}, {{2}}. How was your visit? If you have a minute, a quick Google review helps other people in {{3}} find us.",
    buttons: [
      { type: "quick_reply", id: "FEEDBACK_GREAT", label: "It was great" },
      { type: "quick_reply", id: "FEEDBACK_PROBLEM", label: "Something wasn't right" },
      REVIEW_BUTTON,
    ],
    params: ["clinic name", "first name", "city"],
  },
  review_reminder: {
    kind: "review_reminder",
    env: "WHATSAPP_TEMPLATE_REVIEW_REMINDER",
    defaultName: "review_reminder",
    category: "Marketing",
    body: "Hi {{1}}, if you didn't get a chance yet, here's the link to share how your visit to {{2}} went. Thank you.",
    buttons: [REVIEW_BUTTON],
    params: ["first name", "clinic name"],
  },
  recall: {
    kind: "recall",
    env: "WHATSAPP_TEMPLATE_RECALL",
    defaultName: "recall_due",
    category: "Marketing",
    body: "Hi {{1}}, it's been about {{2}} since your last {{3}} at {{4}}. Would you like to book your next one? Tap below to pick a time that suits.",
    buttons: [
      { type: "quick_reply", id: "RECALL_YES", label: "Book my visit" },
      { type: "quick_reply", id: "REMINDERS_STOP", label: "Stop reminders" },
    ],
    params: ["first name", "time since the visit", "treatment", "clinic name"],
  },
};

/** The approved template name for a kind (renamed with its environment variable). */
export function templateName(kind: ScheduledKind): string {
  const t = VISIT_TEMPLATES[kind];
  return process.env[t.env]?.trim() || t.defaultName;
}

// ---- Words and links ----

/** "Check-up, scale and polish" → "check-up, scale and polish" for the middle of a sentence. */
export function midSentence(name: string): string {
  return /^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
}

/** 182 → "6 months", 42 → "6 weeks", 365 → "a year". */
export function intervalText(days: number): string {
  if (days % 365 === 0) return days === 365 ? "a year" : `${days / 365} years`;
  if (days >= 60) {
    const months = Math.round(days / 30.4);
    return months === 12 ? "a year" : `${months} months`;
  }
  const weeks = Math.round(days / 7);
  return weeks === 1 ? "a week" : `${weeks} weeks`;
}

/** "Wuse II, Abuja" → "Abuja". */
export function cityOf(client: ClientConfig): string {
  return client.clinic.area.split(",").at(-1)?.trim() || client.clinic.area;
}

/** Where this site lives, for links inside messages. */
export function siteUrl(): string {
  const explicit = process.env.SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

/** The clinic's booking page on this site: "/" for the clinic it serves, "/demo/<slug>" for the other demos. */
export function bookingPath(client: ClientConfig, activeId: string): string {
  return client.id === activeId ? "/" : `/demo/${client.slug}`;
}

export function reviewLink(code: string): string {
  return `${siteUrl()}/r/${code}`;
}

/** Day and time of an appointment in clinic time: { day: "Thu 3 Dec", time: "9:30am" }. */
export function appointmentText(client: ClientConfig, at: Date): { date: string; day: string; time: string } {
  const { date, minutes } = localParts(at, client.timeZone);
  return { date, day: formatDate(date, client.locale), time: formatClock(minutes) };
}

/** The clinic's next two open days after today, e.g. ["tomorrow", "Sat 5 Dec"]. */
export function nextOpenDays(client: ClientConfig, now: Date): [string, string] {
  const days = upcomingDays(client.hours, client.timeZone, now, 4).filter((d) => !d.isToday);
  const label = (d: (typeof days)[number] | undefined) => (!d ? "another day" : d.isTomorrow ? "tomorrow" : formatDate(d.date, client.locale));
  return [label(days[0]), label(days[1])];
}

// ---- Template parameters ----

export interface VisitMessage {
  kind: ScheduledKind;
  template: string;
  bodyParams: string[];
  /** In order: quick replies carry "<BUTTON>:<lead id>", the URL button carries the review code. */
  buttons: ({ type: "quick_reply"; payload: string } | { type: "url"; suffix: string })[];
  /** The message as the patient sees it, for the sandbox and the front desk. */
  preview: string;
  buttonLabels: string[];
}

export function visitMessage(
  kind: ScheduledKind,
  client: ClientConfig,
  lead: Lead,
  now: Date,
  extra: { recallDays?: number } = {},
): VisitMessage {
  const t = VISIT_TEMPLATES[kind];
  const name = firstName(lead.name);
  const appt = lead.appointmentAt ? appointmentText(client, lead.appointmentAt) : null;
  let params: string[];
  switch (kind) {
    case "booked":
      params = [lead.treatmentName, appt?.day ?? "", appt?.time ?? "", client.clinic.name, client.clinic.address, client.clinic.mapsUrl];
      break;
    case "reminder":
      params = [name, client.clinic.name, appt?.time ?? "", midSentence(lead.treatmentName)];
      break;
    case "no_show": {
      const [d1, d2] = nextOpenDays(client, now);
      params = [name, client.clinic.name, appt?.day ?? formatDate(localParts(now, client.timeZone).date, client.locale), d1, d2];
      break;
    }
    case "review":
      params = [client.clinic.name, name, cityOf(client)];
      break;
    case "review_reminder":
      params = [name, client.clinic.name];
      break;
    case "recall":
      params = [name, intervalText(extra.recallDays ?? 182), midSentence(lead.treatmentName), client.clinic.name];
      break;
  }
  const code = lead.reviewCode ?? "";
  const buttons = t.buttons.map((b) =>
    b.type === "url" ? { type: "url" as const, suffix: code } : { type: "quick_reply" as const, payload: `${b.id}:${lead.id}` },
  );
  const link = t.buttons.some((b) => b.type === "url") ? `\n${reviewLink(code)}` : "";
  return {
    kind,
    template: templateName(kind),
    bodyParams: params,
    buttons,
    preview: fillTemplate(t.body, params) + link,
    buttonLabels: t.buttons.map((b) => b.label),
  };
}

// ---- Free-form replies (only inside the 24 hours after the patient taps a button) ----

export function referralText(client: ClientConfig, lead: Lead, link: string): string {
  const need = client.category === "dental" ? "needs a dentist" : "would like a skin treatment";
  return `Thank you, ${firstName(lead.name)}. If a friend or family member ${need}, send them your link and you'll both get ${client.referral?.reward ?? "a thank-you from us"}: ${link}`;
}

export function greatNoReferralText(lead: Lead): string {
  return `Thank you, ${firstName(lead.name)}. That's lovely to hear, and we look forward to seeing you again.`;
}

export function problemText(lead: Lead): string {
  return `We're sorry to hear that, ${firstName(lead.name)}. Our manager will call you to put it right. If you'd like to tell us more now, just reply here.`;
}

export function attendText(client: ClientConfig, lead: Lead): string {
  const appt = lead.appointmentAt ? appointmentText(client, lead.appointmentAt) : null;
  return appt
    ? `Thank you, ${firstName(lead.name)}. See you on ${appt.day} at ${appt.time}.`
    : `Thank you, ${firstName(lead.name)}. See you soon.`;
}

export function recallYesText(link: string): string {
  return `Lovely. Pick a day and time here and we'll confirm it on WhatsApp: ${link}`;
}

export function remindersStopText(client: ClientConfig): string {
  return `Done. We won't send you reminders about your next visit. You'll still hear from ${client.clinic.name} about any visit you book.`;
}

/** Email to the manager when a patient taps "Something wasn't right" (SOP 4). */
export function problemAlert(client: ClientConfig, lead: Lead): { subject: string; text: string } {
  const visit = lead.appointmentAt ? appointmentText(client, lead.appointmentAt) : null;
  const call = whatsappLink(lead.phone, `Hi ${firstName(lead.name)}, this is the manager at ${client.clinic.name}. I'm sorry your visit wasn't right. When is a good time to call you?`);
  return {
    subject: `Please call: ${lead.name} said something wasn't right`,
    text: [
      `After their visit, ${lead.name} tapped "Something wasn't right".`,
      "",
      `Patient: ${lead.name}`,
      `Phone: ${formatPhone(lead.phone)}`,
      `Treatment: ${lead.treatmentName}`,
      visit ? `Visit: ${visit.day} at ${visit.time}` : null,
      `Reference: ${lead.reference}`,
      "",
      "Please call them today (SOP 4). No referral message was sent to them.",
      "",
      `Message them on WhatsApp: ${call}`,
    ]
      .filter((line) => line !== null)
      .join("\n"),
  };
}
