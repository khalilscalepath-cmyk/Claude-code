import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, like, lt, lte, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { leads, messages, optOuts, scheduledMessages } from "@/lib/db/schema";
import { makeReference } from "./reference";
import {
  RECEIPT_RANK,
  type Lead,
  type Message,
  type NewLead,
  type NewMessage,
  type ScheduledMessage,
  type Store,
} from "./types";

type LeadRow = typeof leads.$inferSelect;

function toLead(row: LeadRow): Lead {
  return { ...row, utm: row.utm ?? null };
}

const toScheduled = (row: typeof scheduledMessages.$inferSelect) => row as ScheduledMessage;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

export function createPostgresStore(): Store {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");

  return {
    kind: "database",
    leads: {
      async create(input: NewLead) {
        let reference = input.reference;
        // A reference clash is very unlikely (28M combinations); retry with a fresh one if it happens.
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const [row] = await db.insert(leads).values({ ...input, reference }).returning();
            return toLead(row);
          } catch (error) {
            if (!isUniqueViolation(error) || attempt === 2) throw error;
            reference = makeReference(reference.split("-")[0]);
          }
        }
        throw new Error("Could not save lead");
      },
      async createUnique(input: NewLead) {
        const [row] = await db.insert(leads).values(input).onConflictDoNothing({ target: leads.reference }).returning();
        return row ? toLead(row) : null;
      },
      async list({ clientId, limit = 50, since } = {}) {
        const rows = await db
          .select()
          .from(leads)
          .where(and(clientId ? eq(leads.clientId, clientId) : undefined, since ? gte(leads.createdAt, since) : undefined))
          .orderBy(desc(leads.createdAt))
          .limit(limit);
        return rows.map(toLead);
      },
      async get(id) {
        const [row] = await db.select().from(leads).where(eq(leads.id, id)).limit(1);
        return row ? toLead(row) : null;
      },
      async update(id, patch) {
        const [row] = await db.update(leads).set(patch).where(eq(leads.id, id)).returning();
        return row ? toLead(row) : null;
      },
      async byReviewCode(code) {
        const [row] = await db.select().from(leads).where(eq(leads.reviewCode, code)).limit(1);
        return row ? toLead(row) : null;
      },
      async byReferralCode(clientId, code) {
        const [row] = await db
          .select()
          .from(leads)
          .where(and(eq(leads.clientId, clientId), eq(leads.referralCode, code)))
          .limit(1);
        return row ? toLead(row) : null;
      },
      async listByPhone(clientId, phone) {
        const rows = await db
          .select()
          .from(leads)
          .where(and(eq(leads.clientId, clientId), eq(leads.phone, phone)))
          .orderBy(desc(leads.createdAt))
          .limit(100);
        return rows.map(toLead);
      },
      async forDesk({ clientId, since, from, to, limit = 300 }) {
        const rows = await db
          .select()
          .from(leads)
          .where(
            and(
              eq(leads.clientId, clientId),
              or(
                eq(leads.status, "new"),
                gte(leads.createdAt, since),
                gte(leads.statusChangedAt, since),
                and(gte(leads.appointmentAt, from), lt(leads.appointmentAt, to)),
              ),
            ),
          )
          .orderBy(desc(leads.createdAt))
          .limit(limit);
        return rows.map(toLead);
      },
      async appointmentsBetween(from, to, clientIds) {
        const rows = await db
          .select()
          .from(leads)
          .where(
            and(
              eq(leads.status, "booked"),
              isNotNull(leads.appointmentAt),
              gte(leads.appointmentAt, from),
              lt(leads.appointmentAt, to),
              clientIds ? inArray(leads.clientId, clientIds) : undefined,
            ),
          )
          .limit(1000);
        return rows.map(toLead);
      },
      async latestByPhone(phone, clientIds) {
        const [row] = await db
          .select()
          .from(leads)
          .where(and(eq(leads.phone, phone), clientIds ? inArray(leads.clientId, clientIds) : undefined))
          .orderBy(desc(leads.createdAt))
          .limit(1);
        return row ? toLead(row) : null;
      },
      async countByIpSince(ipHash, since) {
        const [row] = await db
          .select({ n: count() })
          .from(leads)
          .where(and(eq(leads.ipHash, ipHash), gte(leads.createdAt, since)));
        return row?.n ?? 0;
      },
      async recordResponse(id, at, seconds) {
        // Only the first reply counts as the response time.
        const [row] = await db.select({ at: leads.firstResponseAt }).from(leads).where(eq(leads.id, id));
        if (row && !row.at) {
          await db.update(leads).set({ firstResponseAt: at, responseSeconds: seconds }).where(eq(leads.id, id));
        }
      },
    },
    messages: {
      async create(input: NewMessage) {
        const [row] = await db
          .insert(messages)
          .values({ ...input, createdAt: input.createdAt ?? new Date(), sentAt: input.sentAt ?? null })
          .returning();
        return row as Message;
      },
      async update(id, patch) {
        await db.update(messages).set(patch).where(eq(messages.id, id));
      },
      async applyReceipt(providerMessageId, status, at, error) {
        const [current] = await db.select().from(messages).where(eq(messages.providerMessageId, providerMessageId));
        if (!current) return null;
        if ((RECEIPT_RANK[status] ?? 0) <= (RECEIPT_RANK[current.status] ?? 0)) return current as Message;
        const patch: Partial<typeof messages.$inferInsert> = { status };
        if (status === "sent" && !current.sentAt) patch.sentAt = at;
        if (status === "delivered") patch.deliveredAt = at;
        if (status === "read") {
          patch.readAt = at;
          if (!current.deliveredAt) patch.deliveredAt = at;
        }
        if (status === "failed") patch.error = error ?? "Delivery failed";
        const [row] = await db.update(messages).set(patch).where(eq(messages.id, current.id)).returning();
        return row as Message;
      },
      async list({ clientId, leadId, limit = 50, since, kinds } = {}) {
        const rows = await db
          .select()
          .from(messages)
          .where(
            and(
              clientId ? eq(messages.clientId, clientId) : undefined,
              leadId ? eq(messages.leadId, leadId) : undefined,
              since ? gte(messages.createdAt, since) : undefined,
              kinds ? inArray(messages.kind, kinds) : undefined,
            ),
          )
          .orderBy(desc(messages.createdAt))
          .limit(limit);
        return rows as Message[];
      },
      async countSince({ to, kind, since, statuses }) {
        const kinds = Array.isArray(kind) ? kind : [kind];
        const [row] = await db
          .select({ n: count() })
          .from(messages)
          .where(and(eq(messages.to, to), inArray(messages.kind, kinds), gte(messages.createdAt, since), inArray(messages.status, statuses)));
        return row?.n ?? 0;
      },
    },
    scheduled: {
      async enqueue(input) {
        const now = new Date();
        // Insert, or re-queue a row that was cancelled (undone). Anything else: already handled.
        const [row] = await db
          .insert(scheduledMessages)
          .values({ ...input, appointmentAt: input.appointmentAt ?? null, status: "queued", createdAt: now, updatedAt: now })
          .onConflictDoUpdate({
            target: scheduledMessages.dedupeKey,
            set: { status: "queued", dueAt: input.dueAt, appointmentAt: input.appointmentAt ?? null, attempts: 0, reason: null, updatedAt: now },
            setWhere: eq(scheduledMessages.status, "cancelled"),
          })
          .returning();
        return row ? toScheduled(row) : null;
      },
      async due(now, { clientIds, limit = 200 } = {}) {
        const rows = await db
          .select()
          .from(scheduledMessages)
          .where(
            and(
              eq(scheduledMessages.status, "queued"),
              lte(scheduledMessages.dueAt, now),
              clientIds ? inArray(scheduledMessages.clientId, clientIds) : undefined,
            ),
          )
          .orderBy(asc(scheduledMessages.dueAt))
          .limit(limit);
        return rows.map(toScheduled);
      },
      async claim(id, now) {
        const rows = await db
          .update(scheduledMessages)
          .set({ status: "sending", attempts: sql`${scheduledMessages.attempts} + 1`, updatedAt: now })
          .where(and(eq(scheduledMessages.id, id), eq(scheduledMessages.status, "queued")))
          .returning({ id: scheduledMessages.id });
        return rows.length === 1;
      },
      async release(id, now, dueAt) {
        await db
          .update(scheduledMessages)
          .set({ status: "queued", updatedAt: now, ...(dueAt ? { dueAt } : {}) })
          .where(and(eq(scheduledMessages.id, id), eq(scheduledMessages.status, "sending")));
      },
      async finish(id, patch, now) {
        await db
          .update(scheduledMessages)
          .set({ reason: null, ...patch, updatedAt: now })
          .where(eq(scheduledMessages.id, id));
      },
      async cancel(leadId, kinds, now) {
        const rows = await db
          .update(scheduledMessages)
          .set({ status: "cancelled", updatedAt: now })
          .where(
            and(
              eq(scheduledMessages.leadId, leadId),
              eq(scheduledMessages.status, "queued"),
              inArray(scheduledMessages.kind, kinds),
            ),
          )
          .returning({ id: scheduledMessages.id });
        return rows.length;
      },
      async list({ clientId, leadId, leadIds, kinds, since, limit = 500 } = {}) {
        if (leadIds && leadIds.length === 0) return [];
        const rows = await db
          .select()
          .from(scheduledMessages)
          .where(
            and(
              clientId ? eq(scheduledMessages.clientId, clientId) : undefined,
              leadId ? eq(scheduledMessages.leadId, leadId) : undefined,
              leadIds ? inArray(scheduledMessages.leadId, leadIds) : undefined,
              kinds ? inArray(scheduledMessages.kind, kinds) : undefined,
              since ? gte(scheduledMessages.updatedAt, since) : undefined,
            ),
          )
          .orderBy(desc(scheduledMessages.updatedAt))
          .limit(limit);
        return rows.map(toScheduled);
      },
    },
    optOuts: {
      async add(clientId, phone, source) {
        await db.insert(optOuts).values({ clientId, phone, source }).onConflictDoNothing();
      },
      async has(clientId, phone) {
        const [row] = await db
          .select({ id: optOuts.id })
          .from(optOuts)
          .where(and(eq(optOuts.clientId, clientId), eq(optOuts.phone, phone)))
          .limit(1);
        return Boolean(row);
      },
    },
    async clearBookings({ clientIds, source, keepLeadId }) {
      if (clientIds.length === 0) return { leads: 0, messages: 0, scheduled: 0 };
      const escaped = source?.replace(/[\\%_]/g, "\\$&");
      const target = and(
        inArray(leads.clientId, clientIds),
        keepLeadId ? ne(leads.id, keepLeadId) : undefined,
        source ? or(eq(leads.source, source), like(leads.source, `${escaped}\\_%`)) : undefined,
      );
      return db.transaction(async (tx) => {
        const ids = tx.select({ id: leads.id }).from(leads).where(target);
        // Without a source, everything at the clinics goes, including messages with no booking (a
        // simulated reply); with one, only the messages of the bookings removed.
        const scheduled = await tx
          .delete(scheduledMessages)
          .where(
            source
              ? inArray(scheduledMessages.leadId, ids)
              : and(inArray(scheduledMessages.clientId, clientIds), keepLeadId ? ne(scheduledMessages.leadId, keepLeadId) : undefined),
          )
          .returning({ id: scheduledMessages.id });
        const gone = await tx
          .delete(messages)
          .where(
            source
              ? inArray(messages.leadId, ids)
              : and(inArray(messages.clientId, clientIds), keepLeadId ? or(isNull(messages.leadId), ne(messages.leadId, keepLeadId)) : undefined),
          )
          .returning({ id: messages.id });
        const removed = await tx.delete(leads).where(target).returning({ id: leads.id });
        return { leads: removed.length, messages: gone.length, scheduled: scheduled.length };
      });
    },
  };
}
