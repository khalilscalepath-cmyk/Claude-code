import type { TimeWindowId } from "@/lib/schedule";

export type LeadStatus = "new" | "contacted" | "booked" | "lost";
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
}

export type NewLead = Omit<
  Lead,
  "id" | "reference" | "createdAt" | "status" | "firstResponseAt" | "responseSeconds" | "ipHash"
> & { reference: string; createdAt: Date; ipHash?: string | null };

export type MessageDirection = "out" | "in";
export type MessageChannel = "whatsapp" | "sms" | "email";
export type MessageKind = "confirmation" | "faq" | "opt_out" | "clinic_alert" | "inbound";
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

export interface Store {
  /** "database" = Postgres via DATABASE_URL; "sandbox" = in memory, resets on redeploy. */
  kind: "database" | "sandbox";
  leads: {
    create(lead: NewLead): Promise<Lead>;
    list(options?: { clientId?: string; limit?: number }): Promise<Lead[]>;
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
    list(options?: { clientId?: string; leadId?: string; limit?: number }): Promise<Message[]>;
    countSince(options: { to: string; kind: MessageKind; since: Date; statuses: MessageStatus[] }): Promise<number>;
  };
  optOuts: {
    add(clientId: string, phone: string, source: string): Promise<void>;
    has(clientId: string, phone: string): Promise<boolean>;
  };
}

/** Receipt order: a late "delivered" never overwrites "read". */
export const RECEIPT_RANK: Record<string, number> = { sending: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
