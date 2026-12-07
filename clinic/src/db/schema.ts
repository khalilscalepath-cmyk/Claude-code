import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/*
 * Data rules (see docs/compliance.md):
 * - Every table except `clinics` is tenant-scoped by a NOT NULL clinic_id.
 * - No clinical detail (reason for visit, treatment notes) is stored in Phase 0 tables.
 * - Consents are an append-only ledger; the latest row per (contact, channel, purpose) wins.
 * - RLS is enabled on every table with no policies: the Supabase data API roles see nothing.
 *   The app connects server-side as the table owner and scopes by clinic_id itself.
 */

export const staffRole = pgEnum("staff_role", ["owner", "manager", "front_desk"]);
export const contactKind = pgEnum("contact_kind", ["patient", "lead"]);
export const channel = pgEnum("channel", ["sms", "email"]);
export const consentPurpose = pgEnum("consent_purpose", ["service", "feedback", "marketing"]);
export const consentStatus = pgEnum("consent_status", ["granted", "revoked"]);
export const consentMethod = pgEnum("consent_method", [
  "booking_form",
  "web_form",
  "inbound_message",
  "staff_entry",
  "import",
]);
export const suppressionReason = pgEnum("suppression_reason", [
  "stop_keyword",
  "staff",
  "bounce",
  "complaint",
]);
export const messageKind = pgEnum("message_kind", [
  "booking_confirmation",
  "appointment_reminder",
  "appointment_change",
  "inquiry_reply",
  "missed_call_reply",
  "follow_up",
  "feedback_request",
  "referral_thanks",
  "reactivation",
]);
export const messageStatus = pgEnum("message_status", [
  "deferred",
  "sending",
  "sent",
  "blocked",
  "failed",
]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const clinics = pgTable(
  "clinics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    timezone: text("timezone").notNull(),
    phone: text("phone"),
    reviewUrl: text("review_url"),
    sendingPaused: boolean("sending_paused").notNull().default(false),
    /** Local wall-clock window for non-urgent messages, minutes from midnight. */
    sendWindowStartMinute: integer("send_window_start_minute").notNull().default(540),
    sendWindowEndMinute: integer("send_window_end_minute").notNull().default(1200),
    dailyMarketingCap: integer("daily_marketing_cap").notNull().default(150),
    marketingGapHours: integer("marketing_gap_hours").notNull().default(72),
    contactDailyCap: integer("contact_daily_cap").notNull().default(6),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("clinics_slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check(
      "clinics_send_window_valid",
      sql`${t.sendWindowStartMinute} >= 0 and ${t.sendWindowEndMinute} <= 1440 and ${t.sendWindowStartMinute} < ${t.sendWindowEndMinute}`,
    ),
    check(
      "clinics_caps_positive",
      sql`${t.dailyMarketingCap} >= 0 and ${t.marketingGapHours} >= 0 and ${t.contactDailyCap} > 0`,
    ),
  ],
).enableRLS();

export const staffMembers = pgTable(
  "staff_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    role: staffRole("role").notNull(),
    /** Set when the person first signs in (auth arrives in Phase 1). */
    authUserId: text("auth_user_id").unique(),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("staff_members_clinic_email_uq").on(t.clinicId, sql`lower(${t.email})`)],
).enableRLS();

export const contacts = pgTable(
  "contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    kind: contactKind("kind").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name"),
    phoneE164: text("phone_e164"),
    email: text("email"),
    /** IANA zone used for quiet hours; falls back to the clinic's zone. */
    timezone: text("timezone"),
    /** Attribution captured from day one: { source, medium, campaign, clickId, referrer, at }. */
    firstTouch: jsonb("first_touch"),
    lastTouch: jsonb("last_touch"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("contacts_clinic_phone_uq")
      .on(t.clinicId, t.phoneE164)
      .where(sql`${t.phoneE164} is not null`),
    index("contacts_clinic_idx").on(t.clinicId),
    check(
      "contacts_phone_e164",
      sql`${t.phoneE164} is null or ${t.phoneE164} ~ '^\\+[1-9][0-9]{6,14}$'`,
    ),
  ],
).enableRLS();

export const consents = pgTable(
  "consents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    channel: channel("channel").notNull(),
    purpose: consentPurpose("purpose").notNull(),
    status: consentStatus("status").notNull(),
    method: consentMethod("method").notNull(),
    /** What the person saw or did, e.g. form version + exact checkbox wording. */
    evidence: text("evidence").notNull(),
    recordedBy: text("recorded_by").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("consents_lookup_idx").on(t.clinicId, t.contactId, t.channel, t.purpose, t.capturedAt),
  ],
).enableRLS();

export const suppressions = pgTable(
  "suppressions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    channel: channel("channel").notNull(),
    /** Normalised address (E.164 phone or lower-case email) — survives contact re-imports. */
    address: text("address").notNull(),
    reason: suppressionReason("reason").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("suppressions_clinic_channel_address_uq").on(t.clinicId, t.channel, t.address),
  ],
).enableRLS();

export const outboundMessages = pgTable(
  "outbound_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    channel: channel("channel").notNull(),
    kind: messageKind("kind").notNull(),
    purpose: consentPurpose("purpose").notNull(),
    toAddress: text("to_address").notNull(),
    body: text("body").notNull(),
    /** One logical message, at most one row — enforced here, not in application code. */
    dedupeKey: text("dedupe_key"),
    status: messageStatus("status").notNull(),
    /** Machine-readable reason for the current status (see modules/messaging/reasons.ts). */
    reason: text("reason"),
    notBefore: timestamp("not_before", { withTimezone: true }).notNull().defaultNow(),
    respondsToInboundAt: timestamp("responds_to_inbound_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    provider: text("provider"),
    providerMessageId: text("provider_message_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("outbound_messages_dedupe_uq")
      .on(t.clinicId, t.dedupeKey)
      .where(sql`${t.dedupeKey} is not null`),
    index("outbound_messages_due_idx").on(t.status, t.notBefore),
    index("outbound_messages_contact_idx").on(t.contactId, t.createdAt),
    index("outbound_messages_clinic_idx").on(t.clinicId, t.createdAt),
  ],
).enableRLS();

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    /** IDs and enums only — never names, phone numbers or free text. */
    props: jsonb("props").notNull().default({}),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("events_clinic_name_time_idx").on(t.clinicId, t.name, t.occurredAt)],
).enableRLS();

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    /** "staff:<uuid>" or "system". */
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: uuid("entity_id"),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_clinic_time_idx").on(t.clinicId, t.createdAt)],
).enableRLS();
