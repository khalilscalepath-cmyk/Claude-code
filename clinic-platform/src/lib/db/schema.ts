import {
  boolean,
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const leadStatusEnum = pgEnum("lead_status", ["new", "contacted", "booked", "lost"]);
export const preferredWindowEnum = pgEnum("preferred_window", ["morning", "afternoon", "evening"]);
export const channelEnum = pgEnum("channel", ["whatsapp", "sms"]);
export const messageDirectionEnum = pgEnum("message_direction", ["out", "in"]);
export const messageChannelEnum = pgEnum("message_channel", ["whatsapp", "sms", "email"]);
export const messageKindEnum = pgEnum("message_kind", ["confirmation", "faq", "opt_out", "clinic_alert", "inbound"]);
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
  },
  (t) => [
    index("leads_client_created_idx").on(t.clientId, t.createdAt),
    index("leads_phone_idx").on(t.phone),
    index("leads_ip_created_idx").on(t.ipHash, t.createdAt),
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
