import { addDays, nowInTimeZone } from "@/lib/schedule";
import { DEFAULT_ASSUMPTIONS, emptyAudit, prospectFields } from "./defaults";
import type { AuditData, ProspectFields } from "./types";

/**
 * [DEMO DATA] Made-up Abuja clinics so the sandbox hub has something to show. Names and
 * numbers are invented (numbers use the unassigned +234 800 000 range). Only used when no
 * database is connected; never written to Postgres.
 */
export function demoProspects(now: Date): { fields: ProspectFields; audit?: AuditData }[] {
  const today = nowInTimeZone("Africa/Lagos", now).date;
  const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
  const p = (fields: Partial<ProspectFields> & Pick<ProspectFields, "name" | "type" | "area">) =>
    prospectFields({ demo: true, source: "Google Maps", ...fields }, now);

  const kestrelAudit = emptyAudit(DEFAULT_ASSUMPTIONS.dental);
  kestrelAudit.whatsapp = { sentAt: ago(50), repliedAt: ago(46.8), noReply: false };
  kestrelAudit.callInHours = { result: "missed", callbackMinutes: null };
  kestrelAudit.callAfterHours = "missed";
  kestrelAudit.checks = {
    onlineBooking: "no",
    instantConfirmation: "no",
    mobileSite: "yes",
    reviewRequests: "no",
    reviewsAnswered: "no",
    recall: "unknown",
  };
  kestrelAudit.google = {
    rating: 4.3,
    reviews: 38,
    competitors: [
      { name: "Nearby clinic A", rating: 4.7, reviews: 210 },
      { name: "Nearby clinic B", rating: 4.5, reviews: 96 },
      { name: "Nearby clinic C", rating: 4.1, reviews: 64 },
    ],
  };

  const orchidAudit = emptyAudit(DEFAULT_ASSUMPTIONS.medspa);
  orchidAudit.whatsapp = { sentAt: ago(30), repliedAt: null, noReply: true };
  orchidAudit.callInHours = { result: "called_back", callbackMinutes: 95 };
  orchidAudit.callAfterHours = "missed";
  orchidAudit.checks = {
    onlineBooking: "no",
    instantConfirmation: "no",
    mobileSite: "no",
    reviewRequests: "no",
    reviewsAnswered: "yes",
    recall: "no",
  };
  orchidAudit.google = { rating: 4.6, reviews: 51, competitors: [{ name: "Nearby med spa", rating: 4.8, reviews: 180 }] };

  return [
    { fields: p({ name: "Kestrel Dental Studio", type: "dental", area: "Wuse II", stage: "audit_sent", whatsapp: "+2348000000101", instagram: "@kestreldental", googleRating: 4.3, googleReviews: 38, nextAction: "Follow up on the audit", nextActionDate: today, contactName: "Dr Ifeoma", contactRole: "Owner" }), audit: kestrelAudit },
    { fields: p({ name: "Orchid Skin Lounge", type: "medspa", area: "Maitama", stage: "call_booked", whatsapp: "+2348000000102", instagram: "@orchidskin", googleRating: 4.6, googleReviews: 51, nextAction: "Sales call with live demo", nextActionDate: addDays(today, 1), contactName: "Halima", contactRole: "Manager", source: "Instagram" }), audit: orchidAudit },
    { fields: p({ name: "Baobab Family Dental", type: "dental", area: "Garki", stage: "new", phone: "+2348000000103", googleRating: 4.1, googleReviews: 22, nextAction: "Run the WhatsApp test", nextActionDate: addDays(today, -1) }) },
    { fields: p({ name: "Juniper Smile Clinic", type: "dental", area: "Jabi", stage: "new", whatsapp: "+2348000000104", googleRating: 4.5, googleReviews: 73, nextAction: "Run the WhatsApp test", nextActionDate: today }) },
    { fields: p({ name: "Marula Aesthetics", type: "medspa", area: "Asokoro", stage: "audited", whatsapp: "+2348000000105", instagram: "@marula.aesthetics", googleRating: 4.8, googleReviews: 120, nextAction: "Send the audit", nextActionDate: today, source: "Instagram" }) },
    { fields: p({ name: "Tamarind Dental Care", type: "dental", area: "Gwarinpa", stage: "demo_done", whatsapp: "+2348000000106", googleRating: 4.4, googleReviews: 45, nextAction: "Send the proposal", nextActionDate: addDays(today, 2), setupFee: 250_000, monthlyFee: 75_000 }) },
    { fields: p({ name: "Indigo Skin Studio", type: "medspa", area: "Wuse II", stage: "cobuild_booked", whatsapp: "+2348000000107", googleRating: 4.7, googleReviews: 88, nextAction: "Co-build call", nextActionDate: addDays(today, 3), setupFee: 350_000, monthlyFee: 100_000, checklist: { "discovery.needs": ago(70), "discovery.numbers": ago(70), "discovery.leak": ago(70), "discovery.demo": ago(70) } }) },
    { fields: p({ name: "Sable Smile Centre", type: "dental", area: "Utako", stage: "lost", phone: "+2348000000108", googleRating: 3.9, googleReviews: 14, lostReason: "Happy with their current front desk" }) },
  ];
}
