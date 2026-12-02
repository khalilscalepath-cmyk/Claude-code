import { and, count, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { leads, messages, optOuts } from "@/lib/db/schema";
import { makeReference } from "./reference";
import { RECEIPT_RANK, type Lead, type Message, type NewLead, type NewMessage, type Store } from "./types";

type LeadRow = typeof leads.$inferSelect;

function toLead(row: LeadRow): Lead {
  return { ...row, utm: row.utm ?? null };
}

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
      async list({ clientId, limit = 50 } = {}) {
        const rows = await db
          .select()
          .from(leads)
          .where(clientId ? eq(leads.clientId, clientId) : undefined)
          .orderBy(desc(leads.createdAt))
          .limit(limit);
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
      async list({ clientId, leadId, limit = 50 } = {}) {
        const rows = await db
          .select()
          .from(messages)
          .where(and(clientId ? eq(messages.clientId, clientId) : undefined, leadId ? eq(messages.leadId, leadId) : undefined))
          .orderBy(desc(messages.createdAt))
          .limit(limit);
        return rows as Message[];
      },
      async countSince({ to, kind, since, statuses }) {
        const [row] = await db
          .select({ n: count() })
          .from(messages)
          .where(and(eq(messages.to, to), eq(messages.kind, kind), gte(messages.createdAt, since), inArray(messages.status, statuses)));
        return row?.n ?? 0;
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
  };
}
