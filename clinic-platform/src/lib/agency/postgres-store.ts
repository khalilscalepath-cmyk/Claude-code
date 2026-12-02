import { and, count, desc, eq, gte } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { agencyLogins, agencySettings, audits, prospects } from "@/lib/db/schema";
import type { AgencySettings, AgencyStore, Audit, Prospect } from "./types";

type ProspectRow = typeof prospects.$inferSelect;
const toProspect = (row: ProspectRow): Prospect => row;
const toAudit = (row: typeof audits.$inferSelect): Audit => row;

export function createAgencyPostgresStore(): AgencyStore {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");

  return {
    kind: "database",
    prospects: {
      async list() {
        const rows = await db.select().from(prospects).orderBy(desc(prospects.updatedAt)).limit(2000);
        return rows.map(toProspect);
      },
      async get(id) {
        const [row] = await db.select().from(prospects).where(eq(prospects.id, id)).limit(1);
        return row ? toProspect(row) : null;
      },
      async create(fields, now) {
        const [row] = await db.insert(prospects).values({ ...fields, createdAt: now, updatedAt: now }).returning();
        return toProspect(row);
      },
      async update(id, fields, now) {
        const [row] = await db.update(prospects).set({ ...fields, updatedAt: now }).where(eq(prospects.id, id)).returning();
        return row ? toProspect(row) : null;
      },
      async remove(id) {
        const rows = await db.delete(prospects).where(eq(prospects.id, id)).returning({ id: prospects.id });
        return rows.length > 0;
      },
    },
    audits: {
      async list() {
        return (await db.select().from(audits)).map(toAudit);
      },
      async get(prospectId) {
        const [row] = await db.select().from(audits).where(eq(audits.prospectId, prospectId)).limit(1);
        return row ? toAudit(row) : null;
      },
      async save(prospectId, data, now) {
        const [row] = await db
          .insert(audits)
          .values({ prospectId, data, createdAt: now, updatedAt: now })
          .onConflictDoUpdate({ target: audits.prospectId, set: { data, updatedAt: now } })
          .returning();
        return toAudit(row);
      },
    },
    settings: {
      async get() {
        const [row] = await db.select().from(agencySettings).where(eq(agencySettings.key, "settings")).limit(1);
        return (row?.value as AgencySettings | undefined) ?? null;
      },
      async set(value) {
        await db
          .insert(agencySettings)
          .values({ key: "settings", value, updatedAt: new Date() })
          .onConflictDoUpdate({ target: agencySettings.key, set: { value, updatedAt: new Date() } });
      },
    },
    logins: {
      async record(ipHash, ok, at) {
        await db.insert(agencyLogins).values({ ipHash, ok, createdAt: at });
      },
      async failuresSince(ipHash, since) {
        const [row] = await db
          .select({ n: count() })
          .from(agencyLogins)
          .where(and(eq(agencyLogins.ipHash, ipHash), eq(agencyLogins.ok, false), gte(agencyLogins.createdAt, since)));
        return row?.n ?? 0;
      },
    },
  };
}
