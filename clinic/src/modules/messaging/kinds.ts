export type Channel = "sms" | "email";
export type ConsentPurpose = "service" | "feedback" | "marketing";

export type MessageKind =
  | "booking_confirmation"
  | "appointment_reminder"
  | "appointment_change"
  | "inquiry_reply"
  | "missed_call_reply"
  | "follow_up"
  | "feedback_request"
  | "referral_thanks"
  | "reactivation";

export type KindRule = {
  /** Which consent the recipient must have given for this message. */
  purpose: ConsentPurpose;
  /**
   * A direct answer to something the person just did (booked, called, asked). If sent within
   * RESPONSIVE_WINDOW_MINUTES of that action it may go out immediately, even outside the
   * clinic's sending hours — they are holding their phone waiting for it.
   */
  responsive: boolean;
};

export const RESPONSIVE_WINDOW_MINUTES = 15;

/**
 * Deliberately conservative defaults; jurisdiction-specific tuning happens per clinic later.
 * Review requests sit under "feedback", never "service", so a patient can stop them separately.
 */
export const KIND_RULES: Record<MessageKind, KindRule> = {
  booking_confirmation: { purpose: "service", responsive: true },
  appointment_reminder: { purpose: "service", responsive: false },
  appointment_change: { purpose: "service", responsive: true },
  inquiry_reply: { purpose: "service", responsive: true },
  missed_call_reply: { purpose: "service", responsive: true },
  follow_up: { purpose: "service", responsive: false },
  feedback_request: { purpose: "feedback", responsive: false },
  referral_thanks: { purpose: "service", responsive: false },
  reactivation: { purpose: "marketing", responsive: false },
};

export const MESSAGE_KINDS = Object.keys(KIND_RULES) as MessageKind[];
