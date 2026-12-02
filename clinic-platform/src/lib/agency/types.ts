/**
 * The agency's own records: clinics we're talking to (prospects), their leak audits,
 * hub settings and PIN attempts. Internal only; never shown to patients.
 */

export const STAGES = [
  { id: "new", label: "New" },
  { id: "audited", label: "Audited" },
  { id: "audit_sent", label: "Audit sent" },
  { id: "call_booked", label: "Call booked" },
  { id: "demo_done", label: "Demo done" },
  { id: "cobuild_booked", label: "Co-build booked" },
  { id: "live", label: "Live" },
  { id: "lost", label: "Lost" },
] as const;
export type Stage = (typeof STAGES)[number]["id"];
export const STAGE_IDS = STAGES.map((s) => s.id) as [Stage, ...Stage[]];
export const stageLabel = (id: Stage) => STAGES.find((s) => s.id === id)?.label ?? id;

export const CLINIC_TYPES = [
  { id: "dental", label: "Dental" },
  { id: "medspa", label: "Med spa" },
] as const;
export type ClinicType = (typeof CLINIC_TYPES)[number]["id"];

export const ABUJA_AREAS = [
  "Wuse II", "Maitama", "Garki", "Asokoro", "Jabi", "Gwarinpa", "Utako", "Wuse", "Lugbe", "Kubwa",
  "Life Camp", "Katampe", "Apo", "Lokogoma",
] as const;

export interface Prospect {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  name: string;
  type: ClinicType;
  area: string;
  contactName: string | null;
  contactRole: string | null;
  whatsapp: string | null;
  phone: string | null;
  instagram: string | null;
  website: string | null;
  googleRating: number | null;
  googleReviews: number | null;
  /** Where we found them: "Google Maps", "Instagram", "Referral"… */
  source: string | null;
  stage: Stage;
  stageHistory: { stage: Stage; at: string }[];
  lostReason: string | null;
  nextAction: string | null;
  /** YYYY-MM-DD in Abuja time. */
  nextActionDate: string | null;
  notes: string | null;
  /** Naira, whole numbers. */
  setupFee: number | null;
  monthlyFee: number | null;
  /** Checklist item id → when it was ticked (ISO). */
  checklist: Record<string, string>;
  /** Seeded [DEMO DATA] record in the sandbox. */
  demo: boolean;
}

export type ProspectFields = Omit<Prospect, "id" | "createdAt" | "updatedAt">;
export type NewProspect = Partial<ProspectFields> & Pick<ProspectFields, "name" | "type" | "area">;

export type YesNo = "yes" | "no" | "unknown";

/** The numbers the ₦ estimates are built from. Shown next to every figure. */
export interface Assumptions {
  /** New-patient WhatsApp enquiries a month. */
  whatsappEnquiries: number;
  /** New-patient phone calls a month. */
  calls: number;
  /** Share of answered enquiries that book (0–1). */
  bookingRate: number;
  /** What a new patient's first visit is worth, ₦. */
  firstVisitValue: number;
  /** Share of WhatsApp enquiries lost when the reply takes over an hour (0–1). */
  slowReplyLoss: number;
  /** Share lost when there is no reply within 24 hours (0–1). */
  noReplyLoss: number;
  /** Share of calls that go unanswered when our test call was missed (0–1). */
  missedCallShare: number;
  /** Share of calls that come after closing (0–1). */
  afterHoursShare: number;
  /** Patients seen in a year. */
  activePatients: number;
  /** Share of them who book again when reminded (0–1). */
  recallReturnShare: number;
  /** What a return visit is worth, ₦. */
  recallVisitValue: number;
}

export interface Competitor {
  name: string;
  rating: number | null;
  reviews: number | null;
}

export interface AuditData {
  whatsapp: { sentAt: string | null; repliedAt: string | null; noReply: boolean };
  callInHours: { result: "answered" | "missed" | "called_back" | null; callbackMinutes: number | null };
  callAfterHours: "answered" | "missed" | null;
  checks: {
    onlineBooking: YesNo;
    instantConfirmation: YesNo;
    mobileSite: YesNo;
    reviewRequests: YesNo;
    reviewsAnswered: YesNo;
    recall: YesNo;
  };
  google: { rating: number | null; reviews: number | null; competitors: Competitor[] };
  assumptions: Assumptions;
  notes: string;
}

export interface Audit {
  prospectId: string;
  data: AuditData;
  createdAt: Date;
  updatedAt: Date;
}

export interface AgencySettings {
  assumptions: Record<ClinicType, Assumptions>;
}

export interface AgencyStore {
  kind: "database" | "sandbox";
  prospects: {
    list(): Promise<Prospect[]>;
    get(id: string): Promise<Prospect | null>;
    create(input: ProspectFields, now: Date): Promise<Prospect>;
    update(id: string, fields: Partial<ProspectFields>, now: Date): Promise<Prospect | null>;
    remove(id: string): Promise<boolean>;
  };
  audits: {
    list(): Promise<Audit[]>;
    get(prospectId: string): Promise<Audit | null>;
    save(prospectId: string, data: AuditData, now: Date): Promise<Audit>;
  };
  settings: {
    get(): Promise<AgencySettings | null>;
    set(value: AgencySettings): Promise<void>;
  };
  logins: {
    record(ipHash: string, ok: boolean, at: Date): Promise<void>;
    failuresSince(ipHash: string, since: Date): Promise<number>;
  };
}
