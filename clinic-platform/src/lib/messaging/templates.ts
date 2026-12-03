/**
 * Every message a patient or clinic receives, in one place, so the copy guard checks it
 * and the WhatsApp template text matches what Meta approved word for word.
 */
import type { ClientConfig } from "@/config/client.config";
import type { Lead } from "@/lib/leads/types";
import { priceLabel } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { formatClock, formatDate, toMinutes, weekdayOf, windowsForHours, type Weekday } from "@/lib/schedule";
import { whatsappLink } from "@/lib/whatsapp";

/**
 * The instant confirmation. Submit this exact body to Meta as a Utility template named
 * WHATSAPP_TEMPLATE_CONFIRMATION (default "booking_request_received"), with three
 * quick-reply buttons labelled as in QUICK_REPLIES. See docs/whatsapp-templates.md.
 */
export const CONFIRMATION_TEMPLATE_BODY =
  "Hi {{1}}, {{2}} has your booking request for {{3}} on {{4}}. We'll message you here to confirm the exact time. Your reference is {{5}}. Reply STOP to opt out.";

export const QUICK_REPLIES = [
  { id: "FAQ_PRICES", label: "Prices" },
  { id: "FAQ_LOCATION", label: "Location" },
  { id: "FAQ_CHANGE", label: "Change time" },
] as const;
export type QuickReplyId = (typeof QUICK_REPLIES)[number]["id"];

/** Words that mean "stop messaging me". "Cancel" is left out: it may mean the booking. */
export const STOP_WORDS = new Set(["STOP", "STOP ALL", "UNSUBSCRIBE", "OPT OUT", "OPTOUT", "END", "QUIT"]);

export function fillTemplate(body: string, params: string[]): string {
  return body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => params[Number(n) - 1] ?? "");
}

/** "Fri 4 Dec, morning (8am–12pm)" */
export function whenText(client: ClientConfig, lead: Pick<Lead, "preferredDate" | "preferredWindow">): string {
  const window = windowsForHours(client.hours[weekdayOf(lead.preferredDate)]).find((w) => w.id === lead.preferredWindow);
  const day = formatDate(lead.preferredDate, client.locale);
  return window ? `${day}, ${window.label.toLowerCase()} (${window.range})` : `${day}, ${lead.preferredWindow}`;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function confirmationParams(client: ClientConfig, lead: Lead): string[] {
  return [firstName(lead.name), client.clinic.name, lead.treatmentName, whenText(client, lead), lead.reference];
}

export function confirmationText(client: ClientConfig, lead: Lead): string {
  return fillTemplate(CONFIRMATION_TEMPLATE_BODY, confirmationParams(client, lead));
}

const DAY_ORDER: { key: Weekday; label: string }[] = [
  { key: "mon", label: "Mon" },
  { key: "tue", label: "Tue" },
  { key: "wed", label: "Wed" },
  { key: "thu", label: "Thu" },
  { key: "fri", label: "Fri" },
  { key: "sat", label: "Sat" },
  { key: "sun", label: "Sun" },
];

/** Answer to the "Prices" button. */
export function pricesAnswer(client: ClientConfig): string {
  const lines = client.services.map((s) => `• ${s.name}: ${priceLabel(s, client.currency)}`);
  const offer = client.voucher
    ? `\n\nThis month: ${client.voucher.headline} ${client.voucher.detail}. ${client.voucher.terms}`
    : "";
  return `Prices at ${client.clinic.name}:\n${lines.join("\n")}${offer}\n\nYou'll always know the full price before treatment starts.`;
}

/** Answer to the "Location" button. */
export function locationAnswer(client: ClientConfig): string {
  const hours = DAY_ORDER.map(({ key, label }) => {
    const h = client.hours[key];
    return `${label}: ${h ? `${formatClock(toMinutes(h.open))}–${formatClock(toMinutes(h.close))}` : "closed"}`;
  });
  return `${client.clinic.name}\n${client.clinic.address}\nDirections: ${client.clinic.mapsUrl}\n\nOpening hours\n${hours.join("\n")}`;
}

/** Answer to the "Change time" button. */
export function changeTimeAnswer(client: ClientConfig, lead: Pick<Lead, "reference"> | null): string {
  const ref = lead ? ` (reference ${lead.reference})` : "";
  return `No problem. Reply here with the day and time that suits you, and we'll move your booking${ref}.`;
}

export function quickReplyAnswer(id: string, client: ClientConfig, lead: Lead | null): string | null {
  if (id === "FAQ_PRICES") return pricesAnswer(client);
  if (id === "FAQ_LOCATION") return locationAnswer(client);
  if (id === "FAQ_CHANGE") return changeTimeAnswer(client, lead);
  return null;
}

export function optOutAnswer(client: ClientConfig): string {
  return `You won't get any more messages from ${client.clinic.name}. If you change your mind, message us here any time.`;
}

export type ConfirmationOutcome = "sent" | "sandbox" | "skipped" | "failed";

/** New-booking email to the front desk. */
export function clinicAlert(
  client: ClientConfig,
  lead: Lead,
  outcome: { status: ConfirmationOutcome; reason?: string | null; retrying?: boolean },
): { subject: string; text: string } {
  const when = whenText(client, lead);
  const reply = whatsappLink(
    lead.phone,
    `Hi ${firstName(lead.name)}, this is ${client.clinic.name} about your ${lead.treatmentName} request (${lead.reference}). Which time suits you best: ...`,
  );
  const status =
    outcome.status === "sent"
      ? "The patient's WhatsApp confirmation went out."
      : outcome.status === "sandbox"
        ? "Sandbox mode: no WhatsApp message was sent. Reply by hand."
        : outcome.status === "skipped"
          ? `No confirmation was sent (${outcome.reason ?? "skipped"}). Reply by hand if needed.`
          : `The WhatsApp confirmation didn't go out (${outcome.reason ?? "error"}). Reply by hand now. ${
              outcome.retrying
                ? "WhatsApp was busy, so we'll try again over the next 30 minutes. If it still doesn't go through, the front desk screen will say so."
                : "WhatsApp didn't go through. Call them."
            }`;
  const voucher = lead.voucherCode ? `\nOffer: ${lead.voucherCode}` : "";
  return {
    subject: `New booking request: ${lead.name}, ${lead.treatmentName}, ${when}`,
    text: [
      `New booking request (${lead.reference})`,
      "",
      `Patient: ${lead.name}`,
      `Phone: ${formatPhone(lead.phone)}`,
      `Treatment: ${lead.treatmentName}`,
      `When: ${when}${voucher}`,
      "",
      status,
      "",
      `Reply on WhatsApp: ${reply}`,
      "",
      "Offer two exact times in their window, then book it (SOP 2).",
    ].join("\n"),
  };
}
