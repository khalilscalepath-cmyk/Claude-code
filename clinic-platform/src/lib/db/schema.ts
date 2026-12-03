import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AuditData, ClinicType, Stage } from "@/lib/agency/types";

export const leadStatusEnum = pgEnum("lead_status", ["new", "contacted", "booked", "lost", "completed", "no_show", "cancelled"]);
export const preferredWindowEnum = pgEnum("preferred_window", ["morning", "afternoon", "evening"]);
export const channelEnum = pgEnum("channel", ["whatsapp", "sms"]);
export const messageDirectionEnum = pgEnum("message_direction", ["out", "in"]);
export const messageChannelEnum = pgEnum("message_channel", ["whatsapp", "sms", "email"]);
export const messageKindEnum = pgEnum("message_kind", [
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
]);
export const messageStatusEnum = pgEnum("message_status", [
  "sending",
  "sent",
  "delivered",
  "read",
  "failed",
  "sandbox",
  "skipped",
  "received",
]);

/** Booking requests from the website (and later other sources). */
export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    clientId: text("client_id").notNull(),
    locationId: text("location_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    source: text("source").notNull().default("website"),
    landingPath: text("landing_path"),
    utm: jsonb("utm").$type<Record<string, string>>(),
    treatmentId: text("treatment_id").notNull(),
    treatmentName: text("treatment_name").notNull(),
    preferredDate: date("preferred_date", { mode: "string" }).notNull(),
    preferredWindow: preferredWindowEnum("preferred_window").notNull(),
    voucherCode: text("voucher_code"),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    channel: channelEnum("channel").notNull(),
    consent: boolean("consent").notNull(),
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    status: leadStatusEnum("status").notNull().default("new"),
    firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
    responseSeconds: real("response_seconds"),
    ipHash: text("ip_hash"),
    // Milestone 4: what happened after the request (SOPs 3 and 4)
    appointmentAt: timestamp("appointment_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    statusChangedAt: timestamp("status_changed_at", { withTimezone: true }),
    patientConfirmedAt: timestamp("patient_confirmed_at", { withTimezone: true }),
    remindersConsent: boolean("reminders_consent").notNull().default(false),
    remindersConsentAt: timestamp("reminders_consent_at", { withTimezone: true }),
    consentSource: text("consent_source").$type<"website" | "desk">().notNull().default("website"),
    reviewCode: text("review_code"),
    reviewOpenedAt: timestamp("review_opened_at", { withTimezone: true }),
    referralCode: text("referral_code"),
    referredByLeadId: uuid("referred_by_lead_id"),
    feedback: text("feedback").$type<"great" | "problem">(),
    feedbackAt: timestamp("feedback_at", { withTimezone: true }),
  },
  (t) => [
    index("leads_client_created_idx").on(t.clientId, t.createdAt),
    index("leads_phone_idx").on(t.phone),
    index("leads_ip_created_idx").on(t.ipHash, t.createdAt),
    index("leads_client_appointment_idx").on(t.clientId, t.appointmentAt),
    index("leads_status_idx").on(t.clientId, t.status),
    uniqueIndex("leads_review_code_idx").on(t.reviewCode),
    uniqueIndex("leads_referral_code_idx").on(t.clientId, t.referralCode),
  ],
);

/** Every message in or out: confirmations, button answers, opt-outs, clinic alerts. */
export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: text("client_id").notNull(),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    direction: messageDirectionEnum("direction").notNull(),
    channel: messageChannelEnum("channel").notNull(),
    kind: messageKindEnum("kind").notNull(),
    to: text("to_address").notNull(),
    body: text("body").notNull(),
    template: text("template"),
    provider: text("provider").$type<"whatsapp" | "resend" | "sandbox">().notNull(),
    providerMessageId: text("provider_message_id"),
    status: messageStatusEnum("status").notNull(),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("messages_provider_id_idx").on(t.providerMessageId),
    index("messages_to_kind_created_idx").on(t.to, t.kind, t.createdAt),
    index("messages_client_created_idx").on(t.clientId, t.createdAt),
  ],
);

/** Numbers that replied STOP. Never message them again. */
export const optOuts = pgTable(
  "opt_outs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: text("client_id").notNull(),
    phone: text("phone").notNull(),
    source: text("source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("opt_outs_client_phone_idx").on(t.clientId, t.phone)],
);

/**
 * Messages that go out later on their own: day-before reminders, missed-visit, thank-you and
 * review, review reminder, recall. One row per booking and occasion (dedupe_key), claimed by
 * one run at a time, so nothing is sent twice.
 */
export const scheduledMessages = pgTable(
  "scheduled_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: text("client_id").notNull(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"booked" | "reminder" | "no_show" | "review" | "review_reminder" | "recall" | "confirmation">().notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    status: text("status").$type<"queued" | "sending" | "sent" | "skipped" | "cancelled" | "failed">().notNull().default("queued"),
    dedupeKey: text("dedupe_key").notNull(),
    appointmentAt: timestamp("appointment_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    reason: text("reason"),
    messageId: uuid("message_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("scheduled_dedupe_idx").on(t.dedupeKey),
    index("scheduled_status_due_idx").on(t.status, t.dueAt),
    index("scheduled_lead_idx").on(t.leadId),
    index("scheduled_client_updated_idx").on(t.clientId, t.updatedAt),
  ],
);

// ---- Agency hub (Milestone 3): internal records, never shown to patients ----

/** Clinics the agency is prospecting, auditing or has taken live. */
export const prospects = pgTable(
  "prospects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    name: text("name").notNull(),
    type: text("type").$type<ClinicType>().notNull(),
    area: text("area").notNull(),
    contactName: text("contact_name"),
    contactRole: text("contact_role"),
    whatsapp: text("whatsapp"),
    phone: text("phone"),
    instagram: text("instagram"),
    website: text("website"),
    googleRating: real("google_rating"),
    googleReviews: integer("google_reviews"),
    source: text("source"),
    stage: text("stage").$type<Stage>().notNull().default("new"),
    stageHistory: jsonb("stage_history").$type<{ stage: Stage; at: string }[]>().notNull().default([]),
    lostReason: text("lost_reason"),
    nextAction: text("next_action"),
    nextActionDate: date("next_action_date", { mode: "string" }),
    notes: text("notes"),
    setupFee: integer("setup_fee"),
    monthlyFee: integer("monthly_fee"),
    checklist: jsonb("checklist").$type<Record<string, string>>().notNull().default({}),
    demo: boolean("demo").notNull().default(false),
  },
  (t) => [index("prospects_stage_idx").on(t.stage), index("prospects_next_action_idx").on(t.nextActionDate)],
);

/** One leak audit per clinic (re-auditing updates it). */
export const audits = pgTable("audits", {
  prospectId: uuid("prospect_id")
    .primaryKey()
    .references(() => prospects.id, { onDelete: "cascade" }),
  data: jsonb("data").$type<AuditData>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Hub settings, e.g. the default numbers behind the ₦ estimates. */
export const agencySettings = pgTable("agency_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** PIN attempts, for the lockout after 5 wrong tries. IPs are stored only as a salted hash. */
export const agencyLogins = pgTable(
  "agency_logins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ipHash: text("ip_hash").notNull(),
    ok: boolean("ok").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("agency_logins_ip_created_idx").on(t.ipHash, t.createdAt)],
);
