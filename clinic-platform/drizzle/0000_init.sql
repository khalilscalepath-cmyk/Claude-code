CREATE TYPE "public"."channel" AS ENUM('whatsapp', 'sms');--> statement-breakpoint
CREATE TYPE "public"."lead_status" AS ENUM('new', 'contacted', 'booked', 'lost');--> statement-breakpoint
CREATE TYPE "public"."preferred_window" AS ENUM('morning', 'afternoon', 'evening');--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"client_id" text NOT NULL,
	"location_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source" text DEFAULT 'website' NOT NULL,
	"landing_path" text,
	"utm" jsonb,
	"treatment_id" text NOT NULL,
	"treatment_name" text NOT NULL,
	"preferred_date" date NOT NULL,
	"preferred_window" "preferred_window" NOT NULL,
	"voucher_code" text,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"channel" "channel" NOT NULL,
	"consent" boolean NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"status" "lead_status" DEFAULT 'new' NOT NULL,
	"first_response_at" timestamp with time zone,
	"response_seconds" integer,
	CONSTRAINT "leads_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
CREATE INDEX "leads_client_created_idx" ON "leads" USING btree ("client_id","created_at");--> statement-breakpoint
CREATE INDEX "leads_phone_idx" ON "leads" USING btree ("phone");