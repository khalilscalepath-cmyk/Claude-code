import { z } from "zod";
import { getActiveClient, getBookableClientIds, getClient } from "@/config/client.config";
import { normalizePhone, phoneError } from "@/lib/phone";
import { isBookable } from "@/lib/schedule";
import { leadInputSchema, MIN_HUMAN_SUBMIT_MS } from "./input";
import { makeReference } from "./reference";
import { getLeadStore } from "./store";

export type FieldErrors = Partial<Record<string, string[]>>;

export type SubmitResult =
  | {
      status: 201 | 200;
      body: {
        ok: true;
        lead: { id: string; reference: string; receivedAt: string };
        storage: "database" | "sandbox" | "ignored";
      };
    }
  | { status: 400 | 500; body: { ok: false; error: string; fieldErrors?: FieldErrors } };

const invalid = (error: string, fieldErrors?: FieldErrors): SubmitResult => ({
  status: 400,
  body: { ok: false, error, fieldErrors },
});

/**
 * Validate and save one booking request. Shared by POST /api/leads and tests.
 * Milestone 2 adds the instant WhatsApp/SMS reply and response-time logging here.
 */
export async function submitLead(raw: unknown, now: Date = new Date()): Promise<SubmitResult> {
  const parsed = leadInputSchema.safeParse(raw);
  if (!parsed.success) {
    return invalid("Check the highlighted answers.", z.flattenError(parsed.error).fieldErrors);
  }
  const input = parsed.data;

  // Spam trap: answer like a success so bots don't learn anything, but save nothing.
  const tooFast = input.startedAt !== undefined && now.getTime() - input.startedAt < MIN_HUMAN_SUBMIT_MS;
  if (input.website || tooFast) {
    return {
      status: 200,
      body: {
        ok: true,
        lead: { id: "ignored", reference: "RECEIVED", receivedAt: now.toISOString() },
        storage: "ignored",
      },
    };
  }

  const clientId = input.clientId || getActiveClient().id;
  if (!getBookableClientIds().includes(clientId)) {
    return invalid("This clinic isn't taking online bookings here.");
  }
  const client = getClient(clientId);

  const service = client.services.find((s) => s.id === input.treatmentId);
  if (!service) return invalid("Choose a treatment from the list.", { treatmentId: ["Choose a treatment from the list."] });

  if (!isBookable(client.hours, client.timeZone, input.preferredDate, input.preferredWindow, now)) {
    return invalid("That time isn't available. Choose another day or time.", {
      preferredDate: ["Choose a day and time from the list."],
    });
  }

  const phone = normalizePhone(input.phone, client.locale);
  if (!phone) return invalid(phoneError(client.locale), { phone: [phoneError(client.locale)] });

  const voucherCode =
    input.voucherCode && client.voucher && input.voucherCode.toUpperCase() === client.voucher.code
      ? client.voucher.code
      : null;

  const utm = input.utm && Object.keys(input.utm).length > 0 ? (input.utm as Record<string, string>) : null;

  try {
    const store = await getLeadStore();
    const lead = await store.create({
      reference: makeReference(client.clinic.shortName),
      clientId: client.id,
      locationId: null,
      createdAt: now,
      source: input.source || "website",
      landingPath: input.landingPath || null,
      utm,
      treatmentId: service.id,
      treatmentName: service.name,
      preferredDate: input.preferredDate,
      preferredWindow: input.preferredWindow,
      voucherCode,
      name: input.name,
      phone,
      channel: client.primaryChannel,
      consent: true,
      consentAt: now,
    });
    // No personal details in logs.
    console.info(`[lead] ${lead.reference} saved for ${client.id} (${store.kind})`);
    return {
      status: 201,
      body: {
        ok: true,
        lead: { id: lead.id, reference: lead.reference, receivedAt: lead.createdAt.toISOString() },
        storage: store.kind,
      },
    };
  } catch (error) {
    console.error("[lead] save failed", error instanceof Error ? error.message : error);
    return {
      status: 500,
      body: {
        ok: false,
        error: "We couldn't save your request. Please message us on WhatsApp instead.",
      },
    };
  }
}
