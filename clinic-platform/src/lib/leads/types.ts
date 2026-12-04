import type { TimeWindowId } from "@/lib/schedule";

/**
 * new → booked (front desk confirmed a time) → completed (visit done) or no_show.
 * cancelled = a confirmed booking called off; lost = a request that never became a booking.
 */
export type LeadStatus = "new" | "contacted" | "booked" | "completed" | "no_show" | "cancelled" | "lost";
export const LEAD_STATUSES: LeadStatus[] = ["new", "contacted", "booked", "completed", "no_show", "cancelled", "lost"];
/** Where the patient said yes to messages: the booking page, or in person at the front desk. */
export type ConsentSource = "website" | "desk";
/** The patient's answer to the thank-you message. */
export type Feedback = "great" | "problem";
export type Channel = "whatsapp" | "sms";

/**
 * One booking request. Carries everything the later steps need:
 * the instant reply (#4) uses phone/channel/treatment, recall (#2) uses
 * treatment and dates, reviews and referrals (#3) use the same patient record.
 */
export interface Lead {
  id: string;
  /** Short code the patient can quote on WhatsApp, e.g. "BSD-7K2QM". */
  reference: string;
  clientId: string;
  /** For multi-location groups later; null for single-location clinics. */
  locationId: string | null;
  createdAt: Date;
  source: string;
  landingPath: string | null;
  utm: Record<string, string> | null;
  treatmentId: string;
  treatmentName: string;
  preferredDate: string;
  preferredWindow: TimeWindowId;
  voucherCode: string | null;
  name: string;
  /** E.164, e.g. "+2348031234567" */
  phone: string;
  channel: Channel;
  consent: boolean;
  consentAt: Date;
  status: LeadStatus;
  /** When the first reply (the instant confirmation) went out. */
  firstResponseAt: Date | null;
  /** Seconds from the request arriving to the first reply going out. */
  responseSeconds: number | null;
  /** One-way hash of the sender's IP, only for the hourly per-device limit. */
  ipHash: string | null;

  // ---- Milestone 4: what happened after the request ----
  /** Exact appointment time, set when the front desk confirms. */
  appointmentAt: Date | null;
  /** When the front desk confirmed the time (counts towards "Confirmed appointments"). */
  confirmedAt: Date | null;
  /** When the visit was marked completed. */
  completedAt: Date | null;
  /** Last time the status changed (Undo is allowed for 1 minute after this). */
  statusChangedAt: Date | null;
  /** When the patient tapped "I'll be there" on the day-before reminder. */
  patientConfirmedAt: Date | null;
  /** Second, optional yes: messages about their next visit (recall). */
  remindersConsent: boolean;
  remindersConsentAt: Date | null;
  consentSource: ConsentSource;
  /** Private code in the tracked review link (/r/<code>). */
  reviewCode: string | null;
  reviewOpenedAt: Date | null;
  /** Public code in this patient's referral link (?ref=<code>). */
  referralCode: string | null;
  /** The patient who referred this one, if they booked through a referral link. */
  referredByLeadId: string | null;
  feedback: Feedback | null;
  feedbackAt: Date | null;
}

/** Fields set later in a booking's life; optional when creating one. */
type LaterFields =
  | "appointmentAt"
  | "confirmedAt"
  | "completedAt"
  | "statusChangedAt"
  | "patientConfirmedAt"
  | "remindersConsent"
  | "remindersConsentAt"
  | "consentSource"
  | "reviewCode"
  | "reviewOpenedAt"
  | "referralCode"
  | "referredByLeadId"
  | "feedback"
  | "feedbackAt";

export type NewLead = Omit<
  Lead,
  "id" | "reference" | "createdAt" | "status" | "firstResponseAt" | "responseSeconds" | "ipHash" | LaterFields
> &
  Partial<Pick<Lead, LaterFields | "status">> & { reference: string; createdAt: Date; ipHash?: string | null };

export type LeadPatch = Partial<Pick<Lead, LaterFields | "status">>;

/** Defaults for the later fields, so both stores create the same record. */
export function laterFieldDefaults(): Pick<Lead, LaterFields> {
  return {
    appointmentAt: null,
    confirmedAt: null,
    completedAt: null,
    statusChangedAt: null,
    patientConfirmedAt: null,
    remindersConsent: false,
    remindersConsentAt: null,
    consentSource: "website",
    reviewCode: null,
    reviewOpenedAt: null,
    referralCode: null,
    referredByLeadId: null,
    feedback: null,
    feedbackAt: null,
  };
}

export type MessageDirection = "out" | "in";
export type MessageChannel = "whatsapp" | "sms" | "email";
export type MessageKind =
  | "confirmation"
  | "faq"
  | "opt_out"
  | "clinic_alert"
  | "inbound"
  // Milestone 4
  | "booked"
  | "reminder"
  | "no_show"
  | "review"
  | "review_reminder"
  | "recall"
  | "referral"
  | "feedback";
export const MESSAGE_KINDS: MessageKind[] = [
  "confirmation",
  "faq",
  "opt_out",
  "clinic_alert",
  "inbound",
  "booked",
  "reminder",
  "no_show",
  "review",
  "review_reminder",
  "recall",
  "referral",
  "feedback",
];
/** whatsapp = WhatsApp Cloud API, resend = email, sandbox = recorded only (no keys set). */
export type MessageProvider = "whatsapp" | "resend" | "sandbox";
export type MessageStatus =
  | "sending"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "sandbox"
  | "skipped"
  | "received";

/** Every message in or out, so response times and delivery can be checked later. */
export interface Message {
  id: string;
  clientId: string;
  leadId: string | null;
  direction: MessageDirection;
  channel: MessageChannel;
  kind: MessageKind;
  /** The patient's number, or the clinic's alert email. */
  to: string;
  body: string;
  template: string | null;
  provider: MessageProvider;
  providerMessageId: string | null;
  status: MessageStatus;
  error: string | null;
  createdAt: Date;
  sentAt: Date | null;
  deliveredAt: Date | null;
  readAt: Date | null;
}

export type NewMessage = Omit<Message, "id" | "createdAt" | "deliveredAt" | "readAt" | "sentAt"> & {
  createdAt?: Date;
  sentAt?: Date | null;
};

export type MessagePatch = Partial<Pick<Message, "status" | "providerMessageId" | "error" | "sentAt">>;

/** The messages after a booking is confirmed (SOPs 3 and 4), each with its own template. */
export type VisitKind = "booked" | "reminder" | "no_show" | "review" | "review_reminder" | "recall";
/**
 * Messages that go out later, on their own: the visit messages, and another try at the
 * instant confirmation when WhatsApp was busy (SOP 2).
 */
export type ScheduledKind = VisitKind | "confirmation";
export const SCHEDULED_KINDS: ScheduledKind[] = ["booked", "reminder", "no_show", "review", "review_reminder", "recall", "confirmation"];
/** queued → sending (claimed by one run) → sent / skipped / failed. cancelled = undone at the desk. */
export type ScheduledStatus = "queued" | "sending" | "sent" | "skipped" | "cancelled" | "failed";

export interface ScheduledMessage {
  id: string;
  clientId: string;
  leadId: string;
  kind: ScheduledKind;
  dueAt: Date;
  status: ScheduledStatus;
  /** One row per lead and occasion, e.g. "<lead>:reminder:<appointment time>", so nothing is queued twice. */
  dedupeKey: string;
  /** The appointment time this message was written for; skipped if the booking has moved since. */
  appointmentAt: Date | null;
  attempts: number;
  /** Why it was skipped or failed, in plain words (never names or numbers). */
  reason: string | null;
  messageId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewScheduled = Pick<ScheduledMessage, "clientId" | "leadId" | "kind" | "dueAt" | "dedupeKey"> & {
  appointmentAt?: Date | null;
};

export interface Store {
  /** "database" = Postgres via DATABASE_URL; "sandbox" = in memory, resets on redeploy. */
  kind: "database" | "sandbox";
  leads: {
    create(lead: NewLead): Promise<Lead>;
    /**
     * Like create, but returns null when the reference is already taken instead of trying a new
     * one. Lets one server claim a job (the day's [DEMO DATA] patients) even with several running.
     */
    createUnique(lead: NewLead): Promise<Lead | null>;
    /** Newest first. `since` filters on when the request arrived. */
    list(options?: { clientId?: string; limit?: number; since?: Date }): Promise<Lead[]>;
    get(id: string): Promise<Lead | null>;
    update(id: string, patch: LeadPatch): Promise<Lead | null>;
    byReviewCode(code: string): Promise<Lead | null>;
    byReferralCode(clientId: string, code: string): Promise<Lead | null>;
    /** Every booking from this number at this clinic, newest first. */
    listByPhone(clientId: string, phone: string): Promise<Lead[]>;
    /**
     * What the front desk needs: open requests, appointments between `from` and `to`, and
     * anything that arrived or changed since `since`.
     */
    forDesk(options: { clientId: string; since: Date; from: Date; to: Date; limit?: number }): Promise<Lead[]>;
    /** Booked appointments starting between `from` and `to` (for day-before reminders). */
    appointmentsBetween(from: Date, to: Date, clientIds?: string[]): Promise<Lead[]>;
    /** The most recent booking from this number (any clinic in the list, or all). */
    latestByPhone(phone: string, clientIds?: string[]): Promise<Lead | null>;
    countByIpSince(ipHash: string, since: Date): Promise<number>;
    recordResponse(id: string, at: Date, seconds: number): Promise<void>;
  };
  messages: {
    create(message: NewMessage): Promise<Message>;
    update(id: string, patch: MessagePatch): Promise<void>;
    /** Apply a delivery receipt. Status only moves forward (sent → delivered → read). */
    applyReceipt(providerMessageId: string, status: "sent" | "delivered" | "read" | "failed", at: Date, error?: string | null): Promise<Message | null>;
    list(options?: { clientId?: string; leadId?: string; limit?: number; since?: Date; kinds?: MessageKind[] }): Promise<Message[]>;
    countSince(options: { to: string; kind: MessageKind | MessageKind[]; since: Date; statuses: MessageStatus[] }): Promise<number>;
  };
  scheduled: {
    /**
     * Queue a message. Returns null when the same dedupeKey is already queued or done, so a
     * double tap or a second run never sends twice. A cancelled row (undone) is queued again.
     */
    enqueue(input: NewScheduled): Promise<ScheduledMessage | null>;
    /** Queued messages due by `now`, oldest first. */
    due(now: Date, options?: { clientIds?: string[]; limit?: number }): Promise<ScheduledMessage[]>;
    /** queued → sending. Only one caller wins, so two runs can't send the same message. */
    claim(id: string, now: Date): Promise<boolean>;
    /** Put a claimed message back to try again later, optionally from a new due time (e.g. the weekly limit). */
    release(id: string, now: Date, dueAt?: Date): Promise<void>;
    finish(id: string, patch: { status: "sent" | "skipped" | "failed"; reason?: string | null; messageId?: string | null }, now: Date): Promise<void>;
    /** Cancel queued messages for a booking (Undo, Change time, Cancel). Returns how many. */
    cancel(leadId: string, kinds: ScheduledKind[], now: Date): Promise<number>;
    list(options?: { clientId?: string; leadId?: string; leadIds?: string[]; kinds?: ScheduledKind[]; since?: Date; limit?: number }): Promise<ScheduledMessage[]>;
  };
  optOuts: {
    add(clientId: string, phone: string, source: string): Promise<void>;
    has(clientId: string, phone: string): Promise<boolean>;
  };
  /**
   * Delete bookings at these clinics, with their messages and queued messages. For demo clinics
   * only: the caller checks. Opt-outs are consent records and always stay.
   * - `source`: only bookings from this source or its sub-sources (demo_seed, demo_seed_*),
   *   and only their messages. Without it, every booking and message at the clinics goes.
   * - `keepLeadId`: spare this one booking (and its messages).
   */
  clearBookings(options: { clientIds: string[]; source?: string; keepLeadId?: string }): Promise<{ leads: number; messages: number; scheduled: number }>;
}

/** Receipt order: a late "delivered" never overwrites "read". */
export const RECEIPT_RANK: Record<string, number> = { sending: 0, sent: 1, delivered: 2, read: 3, failed: 4 };

/** A booking's source is `source` itself or one of its sub-sources (demo_seed, demo_seed_instagram_ad). */
export const fromSource = (leadSource: string, source: string) => leadSource === source || leadSource.startsWith(`${source}_`);
