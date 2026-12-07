import { and, count, desc, eq, inArray, lte, ne, type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { clinics, consents, contacts, outboundMessages, suppressions } from "@/db/schema";
import { type ClinicId, inClinic } from "@/db/tenant";
import { log, redactText } from "@/lib/log";
import { startOfLocalDay } from "@/lib/time";
import { type Channel, KIND_RULES, MESSAGE_KINDS, type MessageKind } from "./kinds";
import { type ClinicPolicy, type Decision, evaluate } from "./policy";
import type { MessagingProvider } from "./providers/types";

/**
 * THE way to send anything to a patient or lead. Nothing else may call a provider.
 *
 * send():        validate → (lock contact) evaluate policy → record row → deliver
 * dispatchDue(): pick up deferred rows that are due → re-evaluate → deliver
 *
 * Every attempt leaves exactly one outbound_messages row with a status and a reason code,
 * so staff can always answer "did this go out, and if not, why?".
 */

export type SendRequest = {
  clinicId: ClinicId;
  contactId: string;
  kind: MessageKind;
  channel: Channel;
  body: string;
  /** Same key → at most one row per clinic, ever. e.g. `reminder:24h:<appointmentId>` */
  dedupeKey?: string;
  /** When the person booked/called/asked — lets a direct reply skip sending hours. */
  respondsToInboundAt?: Date;
  /** Schedule for later; the policy is evaluated when it comes due. */
  notBefore?: Date;
};

export type GateResult =
  | { status: "sent"; messageId: string; immediateResponse: boolean }
  | { status: "deferred"; messageId: string; reason: string; until: Date }
  | { status: "blocked"; messageId: string | null; reason: string }
  | { status: "failed"; messageId: string; reason: "provider_error" };

export class GateError extends Error {
  override name = "GateError";
}

const requestSchema = z.object({
  clinicId: z.uuid(),
  contactId: z.uuid(),
  kind: z.enum(MESSAGE_KINDS as [MessageKind, ...MessageKind[]]),
  channel: z.enum(["sms", "email"]),
  body: z.string().trim().min(1).max(1600),
  dedupeKey: z.string().min(1).max(200).optional(),
  respondsToInboundAt: z.date().optional(),
  notBefore: z.date().optional(),
});

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;

export type GateDeps = {
  db: Db;
  provider: MessagingProvider;
  clock?: () => Date;
  /** Global kill switch (env SENDING_PAUSED). */
  globalPaused?: () => boolean;
};

const ts = (d: Date): SQL => sql`${d.toISOString()}::timestamptz`;
const toDate = (v: unknown): Date | null =>
  v instanceof Date ? v : typeof v === "string" ? new Date(v) : null;
const COUNTED = inArray(outboundMessages.status, ["sending", "sent"]);
const effectiveAt = sql`coalesce(${outboundMessages.sentAt}, ${outboundMessages.createdAt})`;

export function createGate(deps: GateDeps) {
  const clock = deps.clock ?? (() => new Date());
  const globalPaused = deps.globalPaused ?? (() => false);

  async function loadState(
    tx: Executor,
    clinicId: ClinicId,
    contactId: string,
    kind: MessageKind,
    channel: Channel,
    now: Date,
    excludeMessageId?: string,
  ) {
    const [clinic] = await tx.select().from(clinics).where(eq(clinics.id, clinicId)).limit(1);
    if (!clinic) throw new GateError("Unknown clinic");
    const [contact] = await tx
      .select()
      .from(contacts)
      .where(inClinic(contacts, clinicId, eq(contacts.id, contactId)))
      .limit(1);
    if (!contact) throw new GateError("Contact does not belong to this clinic");

    const address = channel === "sms" ? contact.phoneE164 : (contact.email?.toLowerCase() ?? null);
    const purpose = KIND_RULES[kind].purpose;
    const recipientTz = contact.timezone ?? clinic.timezone;
    const notThis = excludeMessageId ? ne(outboundMessages.id, excludeMessageId) : undefined;
    const mine = (...c: (SQL | undefined)[]) =>
      inClinic(outboundMessages, clinicId, COUNTED, notThis, ...c);

    const suppressedRows = address
      ? await tx
          .select({ id: suppressions.id })
          .from(suppressions)
          .where(
            inClinic(
              suppressions,
              clinicId,
              eq(suppressions.channel, channel),
              eq(suppressions.address, address),
            ),
          )
          .limit(1)
      : [];

    const [latestConsent] = await tx
      .select({ status: consents.status })
      .from(consents)
      .where(
        inClinic(
          consents,
          clinicId,
          eq(consents.contactId, contactId),
          eq(consents.channel, channel),
          eq(consents.purpose, purpose),
        ),
      )
      .orderBy(desc(consents.capturedAt))
      .limit(1);

    const [contactToday] = await tx
      .select({ n: count() })
      .from(outboundMessages)
      .where(
        mine(
          eq(outboundMessages.contactId, contactId),
          sql`${effectiveAt} >= ${ts(startOfLocalDay(now, recipientTz))}`,
        ),
      );
    const [lastMarketing] = await tx
      .select({ at: sql`max(${effectiveAt})` })
      .from(outboundMessages)
      .where(
        mine(eq(outboundMessages.contactId, contactId), eq(outboundMessages.purpose, "marketing")),
      );
    const [clinicMarketing] = await tx
      .select({ n: count() })
      .from(outboundMessages)
      .where(
        mine(
          eq(outboundMessages.purpose, "marketing"),
          sql`${effectiveAt} >= ${ts(startOfLocalDay(now, clinic.timezone))}`,
        ),
      );

    const policy: ClinicPolicy = {
      paused: clinic.sendingPaused,
      timezone: clinic.timezone,
      window: {
        startMinute: clinic.sendWindowStartMinute,
        endMinute: clinic.sendWindowEndMinute,
      },
      dailyMarketingCap: clinic.dailyMarketingCap,
      marketingGapHours: clinic.marketingGapHours,
      contactDailyCap: clinic.contactDailyCap,
    };

    return {
      address,
      purpose,
      evaluateAt: (respondsToInboundAt: Date | null): Decision =>
        evaluate({
          now,
          kind,
          channel,
          globalPaused: globalPaused(),
          clinic: policy,
          recipient: { address, timezone: contact.timezone },
          suppressed: suppressedRows.length > 0,
          consent: latestConsent?.status ?? "none",
          respondsToInboundAt,
          history: {
            contactSentToday: contactToday?.n ?? 0,
            lastMarketingSentAt: toDate(lastMarketing?.at),
            clinicMarketingSentToday: clinicMarketing?.n ?? 0,
          },
        }),
    };
  }

  const lockContact = (tx: Tx, contactId: string) =>
    tx.execute(sql`select pg_advisory_xact_lock(hashtext(${contactId}))`);

  async function deliver(messageId: string, channel: Channel, to: string, body: string) {
    try {
      const result = await deps.provider.send({ channel, to, body, idempotencyKey: messageId });
      await deps.db
        .update(outboundMessages)
        .set({
          status: "sent",
          sentAt: clock(),
          provider: deps.provider.name,
          providerMessageId: result.providerMessageId,
          attempts: sql`${outboundMessages.attempts} + 1`,
        })
        .where(eq(outboundMessages.id, messageId));
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await deps.db
        .update(outboundMessages)
        .set({
          status: "failed",
          reason: "provider_error",
          provider: deps.provider.name,
          lastError: redactText(message).slice(0, 500),
          attempts: sql`${outboundMessages.attempts} + 1`,
        })
        .where(eq(outboundMessages.id, messageId));
      log.error("message.provider_error", error, { messageId, provider: deps.provider.name });
      return false;
    }
  }

  async function send(request: SendRequest): Promise<GateResult> {
    const req = requestSchema.parse(request) as SendRequest;
    const now = clock();
    const scheduled = req.notBefore && req.notBefore > now ? req.notBefore : null;

    const recorded = await deps.db.transaction(async (tx) => {
      await lockContact(tx, req.contactId);
      const state = await loadState(tx, req.clinicId, req.contactId, req.kind, req.channel, now);
      const decision: Decision = scheduled
        ? { action: "defer", reason: "quiet_hours", until: scheduled }
        : state.evaluateAt(req.respondsToInboundAt ?? null);

      const status =
        decision.action === "send"
          ? "sending"
          : decision.action === "defer"
            ? "deferred"
            : "blocked";
      const reason = scheduled
        ? "scheduled"
        : decision.action === "send"
          ? decision.immediateResponse
            ? "immediate_response"
            : null
          : decision.reason;

      const [row] = await tx
        .insert(outboundMessages)
        .values({
          clinicId: req.clinicId,
          contactId: req.contactId,
          channel: req.channel,
          kind: req.kind,
          purpose: state.purpose,
          toAddress: state.address ?? "",
          body: req.body,
          dedupeKey: req.dedupeKey ?? null,
          status,
          reason,
          notBefore: decision.action === "defer" ? decision.until : now,
          respondsToInboundAt: req.respondsToInboundAt ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({
          target: [outboundMessages.clinicId, outboundMessages.dedupeKey],
          where: sql`${outboundMessages.dedupeKey} is not null`,
        })
        .returning({ id: outboundMessages.id });

      return { row, decision, address: state.address };
    });

    if (!recorded.row) return { status: "blocked", messageId: null, reason: "duplicate" };
    const messageId = recorded.row.id;
    const { decision } = recorded;

    log.info("message.decision", {
      messageId,
      clinicId: req.clinicId,
      kind: req.kind,
      action: decision.action,
      reason: scheduled ? "scheduled" : decision.action === "send" ? undefined : decision.reason,
    });

    if (decision.action === "block")
      return { status: "blocked", messageId, reason: decision.reason };
    if (decision.action === "defer") {
      return {
        status: "deferred",
        messageId,
        reason: scheduled ? "scheduled" : decision.reason,
        until: decision.until,
      };
    }
    const ok = await deliver(messageId, req.channel, recorded.address ?? "", req.body);
    return ok
      ? { status: "sent", messageId, immediateResponse: decision.immediateResponse }
      : { status: "failed", messageId, reason: "provider_error" };
  }

  /**
   * System job (cron): crosses clinics on purpose, but each row is evaluated with its own
   * clinic_id. Rows are claimed with SKIP LOCKED so parallel runs never double-send.
   */
  async function dispatchDue(limit = 50) {
    const now = clock();
    const tally = { processed: 0, sent: 0, deferred: 0, blocked: 0, failed: 0 };
    const due = await deps.db
      .select({ id: outboundMessages.id })
      .from(outboundMessages)
      .where(and(eq(outboundMessages.status, "deferred"), lte(outboundMessages.notBefore, ts(now))))
      .orderBy(outboundMessages.notBefore)
      .limit(limit);

    for (const { id } of due) {
      const outcome = await deps.db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(outboundMessages)
          .where(and(eq(outboundMessages.id, id), eq(outboundMessages.status, "deferred")))
          .for("update", { skipLocked: true });
        if (!row) return null;
        await lockContact(tx, row.contactId);
        const state = await loadState(
          tx,
          row.clinicId as ClinicId,
          row.contactId,
          row.kind,
          row.channel,
          now,
          row.id,
        );
        const decision = state.evaluateAt(row.respondsToInboundAt);
        await tx
          .update(outboundMessages)
          .set(
            decision.action === "send"
              ? { status: "sending", reason: null, toAddress: state.address ?? row.toAddress }
              : decision.action === "defer"
                ? { reason: decision.reason, notBefore: decision.until }
                : { status: "blocked", reason: decision.reason },
          )
          .where(eq(outboundMessages.id, row.id));
        return { row, decision, address: state.address };
      });

      if (!outcome) continue;
      tally.processed++;
      if (outcome.decision.action === "send") {
        const ok = await deliver(
          outcome.row.id,
          outcome.row.channel,
          outcome.address ?? outcome.row.toAddress,
          outcome.row.body,
        );
        if (ok) tally.sent++;
        else tally.failed++;
      } else if (outcome.decision.action === "defer") tally.deferred++;
      else tally.blocked++;
    }

    if (tally.processed > 0) log.info("message.dispatch", tally);
    return tally;
  }

  return { send, dispatchDue };
}

export type Gate = ReturnType<typeof createGate>;
