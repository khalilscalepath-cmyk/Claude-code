import { z } from "zod";
import { getActiveClient, getBookableClientIds, getClient } from "@/config/client.config";
import { previousConfirmation, sendClinicAlert, sendConfirmation, type ConfirmationResult } from "@/lib/messaging/send";
import { hashIp } from "@/lib/ip";
import { normalizePhone, phoneError } from "@/lib/phone";
import { isBookable } from "@/lib/schedule";
import { leadInputSchema, MIN_HUMAN_SUBMIT_MS } from "./input";
import { makeReference } from "./reference";
import { getStore } from "./store";
import { logFailure, scrub } from "@/lib/log";

export type FieldErrors = Partial<Record<string, string[]>>;

/** What the booking screen shows about the confirmation message. */
export type MessagePreview = Pick<ConfirmationResult, "status" | "channel" | "seconds" | "preview" | "buttons" | "reason">;

export type SubmitResult =
  | {
      status: 201 | 200;
      body: {
        ok: true;
        lead: { id: string; reference: string; receivedAt: string };
        storage: "database" | "sandbox" | "ignored";
        message: MessagePreview | null;
      };
    }
  | { status: 400 | 429 | 500; body: { ok: false; error: string; fieldErrors?: FieldErrors; /** Ties a 500 to its log line. */ code?: string } };

export interface SubmitContext {
  now?: Date;
  /** The sender's IP, only used (hashed) for the hourly limit. */
  ip?: string | null;
  /** Keep work running after the response is sent (Next.js `after`). */
  defer?: (work: Promise<unknown>) => void;
  /** How long to wait for WhatsApp before answering the screen. */
  sendTimeoutMs?: number;
}

/** More than this many requests from one device in an hour is not a patient. */
export const MAX_LEADS_PER_IP_PER_HOUR = 5;
/**
 * A second request from the same number at the same clinic within this time is the same
 * request sent twice (a dropped connection, a second tap): same reference, nothing sent again.
 * Changes after that go through WhatsApp (SOP 2).
 */
export const DUPLICATE_WINDOW_MS = 30 * 60_000;

const invalid = (error: string, fieldErrors?: FieldErrors): SubmitResult => ({
  status: 400,
  body: { ok: false, error, fieldErrors },
});


/**
 * Validate and save one booking request, then confirm it to the patient straight away
 * (AI Employee #4) and tell the front desk. Shared by POST /api/leads and tests.
 */
export async function submitLead(raw: unknown, ctx: SubmitContext = {}): Promise<SubmitResult> {
  const now = ctx.now ?? new Date();
  const parsed = leadInputSchema.safeParse(raw);
  if (!parsed.success) {
    return invalid("Check the highlighted answers", z.flattenError(parsed.error).fieldErrors);
  }
  const input = parsed.data;

  // Spam trap: answer like a success so bots don't learn anything, but save and send nothing.
  const tooFast = input.startedAt !== undefined && now.getTime() - input.startedAt < MIN_HUMAN_SUBMIT_MS;
  if (input.website || tooFast) {
    return {
      status: 200,
      body: {
        ok: true,
        lead: { id: "ignored", reference: "RECEIVED", receivedAt: now.toISOString() },
        storage: "ignored",
        message: null,
      },
    };
  }

  const clientId = input.clientId || getActiveClient().id;
  if (!getBookableClientIds().includes(clientId)) {
    return invalid("This clinic isn't taking online bookings here");
  }
  const client = getClient(clientId);

  const service = client.services.find((s) => s.id === input.treatmentId);
  if (!service) return invalid("Choose a treatment from the list", { treatmentId: ["Choose a treatment from the list"] });

  if (!isBookable(client.hours, client.timeZone, input.preferredDate, input.preferredWindow, now)) {
    return invalid("That time isn't available. Choose another day or time.", {
      preferredDate: ["Choose a day and time from the list"],
    });
  }

  const phone = normalizePhone(input.phone, client.locale);
  if (!phone) return invalid(phoneError(client.locale), { phone: [phoneError(client.locale)] });

  const voucherCode =
    input.voucherCode && client.voucher && input.voucherCode.toUpperCase() === client.voucher.code
      ? client.voucher.code
      : null;

  const utm = input.utm && Object.keys(input.utm).length > 0 ? (input.utm as Record<string, string>) : null;
  const ipHash = ctx.ip ? hashIp(ctx.ip) : null;

  let store;
  let lead;
  try {
    store = await getStore();
    const since = now.getTime() - DUPLICATE_WINDOW_MS;
    const earlier = (await store.leads.listByPhone(client.id, phone)).find(
      (l) => l.consentSource === "website" && l.createdAt.getTime() >= since && l.status !== "lost" && l.status !== "cancelled",
    );
    if (earlier) {
      console.info(`[lead] ${earlier.reference} sent again, nothing new saved or sent`);
      return {
        status: 200,
        body: {
          ok: true,
          lead: { id: earlier.id, reference: earlier.reference, receivedAt: earlier.createdAt.toISOString() },
          storage: store.kind,
          message: await previousConfirmation(client, earlier, store),
        },
      };
    }
    if (ipHash && (await store.leads.countByIpSince(ipHash, new Date(now.getTime() - 3_600_000))) >= MAX_LEADS_PER_IP_PER_HOUR) {
      return {
        status: 429,
        body: {
          ok: false,
          error: "Too many booking requests from this device. Message us on WhatsApp and we'll book you in.",
        },
      };
    }
    // A friend's referral link: remember who sent them (SOP 4). Never their own link.
    const referrer = input.ref ? await store.leads.byReferralCode(client.id, input.ref.toLowerCase()) : null;
    const referredBy = referrer && referrer.phone !== phone ? referrer : null;
    lead = await store.leads.create({
      reference: makeReference(client.clinic.shortName),
      clientId: client.id,
      locationId: null,
      createdAt: now,
      source: referredBy ? "referral" : input.source || "website",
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
      consentSource: "website",
      remindersConsent: input.remindersConsent === true,
      remindersConsentAt: input.remindersConsent ? now : null,
      referredByLeadId: referredBy?.id ?? null,
      ipHash,
    });
    // No personal details in logs.
    console.info(`[lead] ${lead.reference} saved for ${client.id} (${store.kind})`);
  } catch (error) {
    const code = logFailure("lead", "save booking", error);
    return {
      status: 500,
      body: { ok: false, error: `We couldn't save your request. Please message us on WhatsApp instead. Error code ${code}.`, code },
    };
  }

  // The booking is saved. From here on a messaging problem never fails the request:
  // the front desk gets the alert and replies by hand (SOP 2).
  let message: MessagePreview | null = null;
  let confirmation: Promise<ConfirmationResult>;
  try {
    // The front-desk email waits for the send itself, so it can say if WhatsApp failed after the screen was answered.
    let settled: Promise<ConfirmationResult> | null = null;
    const result = await sendConfirmation(client, lead, store, {
      now: ctx.now ? () => now : undefined,
      timeoutMs: ctx.sendTimeoutMs,
      defer: ctx.defer,
      settled: (final) => (settled = final),
    });
    message = result;
    const failed = (error: unknown): ConfirmationResult => ({ ...result, status: "failed", seconds: null, reason: error instanceof Error ? error.message : String(error) });
    confirmation = (settled ?? Promise.resolve(result)).catch(failed);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`[whatsapp] confirmation for ${lead.reference} crashed: ${scrub(reason)}`);
    confirmation = Promise.resolve({
      status: "failed",
      channel: client.primaryChannel,
      seconds: null,
      preview: "",
      buttons: [],
      reason,
    });
  }
  const alert = sendClinicAlert(client, lead, confirmation, store).catch((error: unknown) =>
    logFailure("email", `alert for ${lead.reference}`, error),
  );
  if (ctx.defer) ctx.defer(alert);
  else await alert;

  return {
    status: 201,
    body: {
      ok: true,
      lead: { id: lead.id, reference: lead.reference, receivedAt: lead.createdAt.toISOString() },
      storage: store.kind,
      message,
    },
  };
}
