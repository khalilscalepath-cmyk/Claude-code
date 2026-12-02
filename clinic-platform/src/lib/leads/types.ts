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
  /** Filled in by the instant reply (Milestone 2). */
  firstResponseAt: Date | null;
  responseSeconds: number | null;
}

export type NewLead = Omit<
  Lead,
  "id" | "reference" | "createdAt" | "status" | "firstResponseAt" | "responseSeconds"
> & { reference: string; createdAt: Date };

export interface LeadStore {
  /** "database" = Postgres via DATABASE_URL; "sandbox" = in memory, resets on redeploy. */
  kind: "database" | "sandbox";
  create(lead: NewLead): Promise<Lead>;
  list(options?: { clientId?: string; limit?: number }): Promise<Lead[]>;
}
