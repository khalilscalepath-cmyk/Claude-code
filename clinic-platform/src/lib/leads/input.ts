import { z } from "zod";

/** What the booking form (or another lead source) sends to POST /api/leads. */
export const leadInputSchema = z.object({
  clientId: z.string().max(64).optional(),
  treatmentId: z.string({ error: "Choose a treatment" }).min(1, "Choose a treatment").max(64),
  preferredDate: z.string({ error: "Choose a day" }).regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a day"),
  preferredWindow: z.enum(["morning", "afternoon", "evening"], { error: "Choose a time of day" }),
  name: z.string({ error: "Enter your name" }).trim().min(2, "Enter your name").max(80, "Use a shorter name"),
  phone: z.string({ error: "Enter your phone number" }).trim().min(7, "Enter your phone number").max(24, "Check your phone number"),
  consent: z.literal(true, { error: "Tick the box so we can message you about this booking" }),
  /** Optional second tick: "Also remind me when my next check-up is due". */
  remindersConsent: z.boolean().optional(),
  /** Referral code from a friend's link (?ref=…). Unknown codes are ignored. */
  ref: z.string().trim().max(16).regex(/^[a-z0-9]*$/i).optional(),
  voucherCode: z.string().trim().max(16).optional(),
  source: z.string().trim().max(40).optional(),
  landingPath: z.string().trim().max(200).optional(),
  utm: z
    .object({
      source: z.string().max(120),
      medium: z.string().max(120),
      campaign: z.string().max(120),
      content: z.string().max(120),
      term: z.string().max(120),
    })
    .partial()
    .optional(),
  /** Hidden field. People never fill it; spam bots do. */
  website: z.string().max(200).optional(),
  /** When the form was opened (ms since epoch). Sub-2-second submissions are bots. */
  startedAt: z.number().int().positive().optional(),
});

export type LeadInput = z.infer<typeof leadInputSchema>;

export const MIN_HUMAN_SUBMIT_MS = 2000;
