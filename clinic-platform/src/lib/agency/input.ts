import { z } from "zod";
import { ITEM_IDS } from "./checklists";
import { STAGE_IDS } from "./types";

const text = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable().optional();
const share = z.number().min(0).max(1);
const count = z.number().int().min(0).max(1_000_000);
const naira = z.number().int().min(0).max(1_000_000_000);
const iso = z.iso.datetime({ offset: true }).nullable();

export const prospectInputSchema = z.object({
  name: z.string({ error: "Enter the clinic's name" }).trim().min(2, "Enter the clinic's name").max(120),
  type: z.enum(["dental", "medspa"], { error: "Choose dental or med spa" }),
  area: z.string({ error: "Enter the area" }).trim().min(2, "Enter the area").max(60),
  contactName: text(80),
  contactRole: text(60),
  whatsapp: text(30),
  phone: text(30),
  instagram: text(120),
  website: text(200),
  googleRating: z.number().min(1).max(5).nullable().optional(),
  googleReviews: count.nullable().optional(),
  source: text(60),
  stage: z.enum(STAGE_IDS).optional(),
  lostReason: text(200),
  nextAction: text(120),
  nextActionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notes: text(4000),
  setupFee: naira.nullable().optional(),
  monthlyFee: naira.nullable().optional(),
});
export type ProspectInput = z.infer<typeof prospectInputSchema>;

export const prospectPatchSchema = prospectInputSchema.partial().extend({
  /** Tick or untick one checklist item. */
  tick: z
    .object({ id: z.string().refine((id) => ITEM_IDS.has(id), "Unknown checklist item"), done: z.boolean() })
    .optional(),
});
export type ProspectPatch = z.infer<typeof prospectPatchSchema>;

export const assumptionsSchema = z.object({
  whatsappEnquiries: count,
  calls: count,
  bookingRate: share,
  firstVisitValue: naira,
  slowReplyLoss: share,
  noReplyLoss: share,
  missedCallShare: share,
  afterHoursShare: share,
  activePatients: count,
  recallReturnShare: share,
  recallVisitValue: naira,
});

const yesNo = z.enum(["yes", "no", "unknown"]);

export const auditSchema = z.object({
  whatsapp: z.object({ sentAt: iso, repliedAt: iso, noReply: z.boolean() }),
  callInHours: z.object({
    result: z.enum(["answered", "missed", "called_back"]).nullable(),
    callbackMinutes: z.number().int().min(0).max(100_000).nullable(),
  }),
  callAfterHours: z.enum(["answered", "missed"]).nullable(),
  checks: z.object({
    onlineBooking: yesNo,
    instantConfirmation: yesNo,
    mobileSite: yesNo,
    reviewRequests: yesNo,
    reviewsAnswered: yesNo,
    recall: yesNo,
  }),
  google: z.object({
    rating: z.number().min(1).max(5).nullable(),
    reviews: count.nullable(),
    competitors: z
      .array(z.object({ name: z.string().trim().max(120), rating: z.number().min(1).max(5).nullable(), reviews: count.nullable() }))
      .max(5),
  }),
  assumptions: assumptionsSchema,
  notes: z.string().max(4000),
});
