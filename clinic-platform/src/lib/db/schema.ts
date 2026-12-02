import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const leadStatusEnum = pgEnum("lead_status", ["new", "contacted", "booked", "lost"]);
export const preferredWindowEnum = pgEnum("preferred_window", ["morning", "afternoon", "evening"]);
export const channelEnum = pgEnum("channel", ["whatsapp", "sms"]);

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
    responseSeconds: integer("response_seconds"),
  },
  (t) => [
    index("leads_client_created_idx").on(t.clientId, t.createdAt),
    index("leads_phone_idx").on(t.phone),
  ],
);
