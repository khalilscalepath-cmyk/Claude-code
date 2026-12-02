import type { Assumptions, AuditData, ClinicType, ProspectFields } from "./types";

/**
 * [DEMO DATA] Starting numbers for the ₦ estimates, until you replace them with real ones
 * in the hub (Audit → Numbers → "Use as default"). They are placeholders, not market data.
 */
export const DEFAULT_ASSUMPTIONS: Record<ClinicType, Assumptions> = {
  dental: {
    whatsappEnquiries: 60,
    calls: 40,
    bookingRate: 0.4,
    firstVisitValue: 25_000,
    slowReplyLoss: 0.3,
    noReplyLoss: 0.6,
    missedCallShare: 0.25,
    afterHoursShare: 0.2,
    activePatients: 500,
    recallReturnShare: 0.1,
    recallVisitValue: 20_000,
  },
  medspa: {
    whatsappEnquiries: 50,
    calls: 25,
    bookingRate: 0.35,
    firstVisitValue: 60_000,
    slowReplyLoss: 0.3,
    noReplyLoss: 0.6,
    missedCallShare: 0.25,
    afterHoursShare: 0.25,
    activePatients: 300,
    recallReturnShare: 0.15,
    recallVisitValue: 50_000,
  },
};

export function emptyAudit(assumptions: Assumptions): AuditData {
  return {
    whatsapp: { sentAt: null, repliedAt: null, noReply: false },
    callInHours: { result: null, callbackMinutes: null },
    callAfterHours: null,
    checks: {
      onlineBooking: "unknown",
      instantConfirmation: "unknown",
      mobileSite: "unknown",
      reviewRequests: "unknown",
      reviewsAnswered: "unknown",
      recall: "unknown",
    },
    google: { rating: null, reviews: null, competitors: [] },
    assumptions: { ...assumptions },
    notes: "",
  };
}

export function prospectFields(input: Partial<ProspectFields> & Pick<ProspectFields, "name" | "type" | "area">, now: Date): ProspectFields {
  const stage = input.stage ?? "new";
  return {
    name: input.name,
    type: input.type,
    area: input.area,
    contactName: input.contactName ?? null,
    contactRole: input.contactRole ?? null,
    whatsapp: input.whatsapp ?? null,
    phone: input.phone ?? null,
    instagram: input.instagram ?? null,
    website: input.website ?? null,
    googleRating: input.googleRating ?? null,
    googleReviews: input.googleReviews ?? null,
    source: input.source ?? null,
    stage,
    stageHistory: input.stageHistory ?? [{ stage, at: now.toISOString() }],
    lostReason: input.lostReason ?? null,
    nextAction: input.nextAction ?? null,
    nextActionDate: input.nextActionDate ?? null,
    notes: input.notes ?? null,
    setupFee: input.setupFee ?? null,
    monthlyFee: input.monthlyFee ?? null,
    checklist: input.checklist ?? {},
    demo: input.demo ?? false,
  };
}
