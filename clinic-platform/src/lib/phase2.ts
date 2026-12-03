/**
 * Phase 2 hooks: what's agreed for missed calls, call notes and ads (SOPs 8 to 10), so the
 * pieces fit when they're built. Nothing here runs: no endpoint, no screen, no message, and no
 * tracking code on any page. The switches in each clinic's config are locked off.
 */

export type Phase2Feature = "missedCalls" | "callNotes" | "adTracking";

export interface Phase2Item {
  id: Phase2Feature;
  title: string;
  sop: string;
  /** What it will do, in the words used with clinics. */
  what: string;
  /** What has to be true before it can be built. */
  needs: string;
}

/** Shown on the agency playbook as "Coming soon". Never on a patient page or /desk. */
export const PHASE2: Phase2Item[] = [
  {
    id: "missedCalls",
    title: "Missed calls",
    sop: "SOP 8",
    what: "A WhatsApp to anyone whose call wasn't answered, within a minute, and a Call back button on the front desk.",
    needs: "A clinic phone line that reports missed calls (a VoIP number or call-forwarding service), and template N approved by Meta.",
  },
  {
    id: "callNotes",
    title: "Call notes and coaching",
    sop: "SOP 9",
    what: "A one-line note on each booking, and a weekly count of why people didn't book, for the 15-minute review.",
    needs: "Four weeks of notes kept by hand first, so the outcomes list matches what the front desk really hears.",
  },
  {
    id: "adTracking",
    title: "Ads and offers",
    sop: "SOP 10",
    what: "Confirmed bookings sent back to Meta and Google ads, so they find more people like them.",
    needs: "The clinic's agreement, a cookie notice if needed, and the ad account keys. Bookings by source works already.",
  },
];

/**
 * What a phone provider will send when a call is missed: POST, JSON, signed with
 * MISSED_CALL_WEBHOOK_SECRET in an `X-Signature` header (HMAC-SHA256 of the raw body, hex).
 * Agreed shape only. There is no endpoint yet (docs/whatsapp-templates.md, section 9).
 */
export interface MissedCallEvent {
  /** The provider's id for the call, so a repeated delivery is ignored. */
  callId: string;
  /** The clinic number that was rung, E.164. Picks the clinic. */
  clinicNumber: string;
  /** Who rang, E.164. Never written to logs. */
  callerNumber: string;
  /** When the call started, ISO 8601. */
  at: string;
  /** How long it rang before it stopped, in seconds. */
  ringSeconds: number;
  /** True when the caller left a voicemail. */
  voicemail: boolean;
}

/** SOP 9's outcomes, word for word. */
export const CALL_OUTCOMES = ["booked", "thinking", "price too high", "went elsewhere", "not a patient"] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];

/** One line per call or chat (SOP 9). No medical details, no phone number. */
export interface CallNote {
  /** The booking it belongs to, when there is one. */
  leadId: string | null;
  clientId: string;
  /** ISO 8601 */
  at: string;
  channel: "call" | "whatsapp" | "walk-in";
  /** What they wanted, a few words: "whitening price". At most 80 characters. */
  wanted: string;
  outcome: CallOutcome;
  /** Why they didn't book, a few words. Null when they booked. */
  reason: string | null;
  /** First name of the person at the front desk. */
  by: string;
}

/** Names agreed for Phase 2 keys. Listed in .env.example; nothing reads them yet. */
export const PHASE2_ENV = ["MISSED_CALL_WEBHOOK_SECRET", "META_PIXEL_ID", "META_CONVERSIONS_TOKEN", "GOOGLE_ADS_CONVERSION_ID"] as const;
