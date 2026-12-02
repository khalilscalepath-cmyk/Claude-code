import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { leads } from "@/lib/db/schema";
import { makeReference } from "./reference";
import type { Lead, LeadStore, NewLead } from "./types";

type Row = typeof leads.$inferSelect;

function toLead(row: Row): Lead {
  return { ...row, utm: row.utm ?? null };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

export function createPostgresStore(): LeadStore {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return {
    kind: "database",
    async create(input: NewLead) {
      let reference = input.reference;
      // A reference clash is very unlikely (28M combinations); retry with a fresh one if it happens.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const [row] = await db
            .insert(leads)
            .values({ ...input, reference })
            .returning();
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
  };
}
