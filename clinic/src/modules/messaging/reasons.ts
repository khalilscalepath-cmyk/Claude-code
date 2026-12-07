/** Plain-language labels for staff screens. Keys are stored in outbound_messages.reason. */
export const REASON_LABELS: Record<string, string> = {
  scheduled: "Scheduled for later",
  quiet_hours: "Held until sending hours",
  marketing_gap: "Held — recently contacted",
  clinic_daily_cap: "Held — today's limit reached",
  contact_daily_cap: "Daily limit for this person reached",
  sending_paused: "Sending is paused",
  no_address: "No phone or email on file",
  opted_out: "Opted out (STOP)",
  no_consent: "No permission for this kind of message",
  duplicate: "Already sent once",
  provider_error: "Couldn't deliver — will need a retry",
  immediate_response: "Sent right away (reply to their action)",
};

export function reasonLabel(code: string | null | undefined): string {
  if (!code) return "";
  return REASON_LABELS[code] ?? code;
}
