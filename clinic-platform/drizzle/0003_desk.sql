ALTER TYPE "public"."lead_status" ADD VALUE IF NOT EXISTS 'completed';--> statement-breakpoint
ALTER TYPE "public"."lead_status" ADD VALUE IF NOT EXISTS 'no_show';--> statement-breakpoint
ALTER TYPE "public"."lead_status" ADD VALUE IF NOT EXISTS 'cancelled';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE IF NOT EXISTS 'booked';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE IF NOT EXISTS 'reminder';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE IF NOT EXISTS 'no_show';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE IF NOT EXISTS 'review';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE IF NOT EXISTS 'review_reminder';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE IF NOT EXISTS 'recall';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE IF NOT EXISTS 'referral';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE IF NOT EXISTS 'feedback';--> statement-breakpoint
CREATE TABLE "scheduled_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" text NOT NULL,
	"lead_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"dedupe_key" text NOT NULL,
	"appointment_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"reason" text,
	"message_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "appointment_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "status_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "patient_confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "reminders_consent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "reminders_consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "consent_source" text DEFAULT 'website' NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "review_code" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "review_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "referral_code" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "referred_by_lead_id" uuid;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "feedback" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "feedback_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scheduled_messages" ADD CONSTRAINT "scheduled_messages_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "scheduled_dedupe_idx" ON "scheduled_messages" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "scheduled_status_due_idx" ON "scheduled_messages" USING btree ("status","due_at");--> statement-breakpoint
CREATE INDEX "scheduled_lead_idx" ON "scheduled_messages" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "scheduled_client_updated_idx" ON "scheduled_messages" USING btree ("client_id","updated_at");--> statement-breakpoint
CREATE INDEX "leads_client_appointment_idx" ON "leads" USING btree ("client_id","appointment_at");--> statement-breakpoint
CREATE INDEX "leads_status_idx" ON "leads" USING btree ("client_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "leads_review_code_idx" ON "leads" USING btree ("review_code");--> statement-breakpoint
CREATE UNIQUE INDEX "leads_referral_code_idx" ON "leads" USING btree ("client_id","referral_code");