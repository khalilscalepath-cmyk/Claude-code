import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { getEnv } from "@/lib/env";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export type DbHandle = {
  db: Db;
  kind: "pglite" | "postgres";
  migrate: () => Promise<void>;
  close: () => Promise<void>;
};

export const MIGRATIONS_FOLDER = path.join(process.cwd(), "src/db/migrations");

export type OpenOptions =
  | { url: string }
  | { dir: string }
  /** In-memory PGlite, for tests. */
  | { memory: true };

export function openDb(options?: OpenOptions): DbHandle {
  const env = getEnv();
  const opts: OpenOptions =
    options ?? (env.DATABASE_URL ? { url: env.DATABASE_URL } : { dir: env.PGLITE_DIR });

  if ("url" in opts) {
    // prepare:false keeps us compatible with transaction-mode poolers (Supabase/PgBouncer).
    const client = postgres(opts.url, { prepare: false, max: 5, onnotice: () => {} });
    const db = drizzlePostgres({ client, schema }) as unknown as Db;
    return {
      db,
      kind: "postgres",
      migrate: () =>
        migratePostgres(drizzlePostgres({ client }), { migrationsFolder: MIGRATIONS_FOLDER }),
      close: () => client.end({ timeout: 5 }),
    };
  }

  if ("dir" in opts) mkdirSync(opts.dir, { recursive: true });
  const client = "memory" in opts ? new PGlite() : new PGlite(opts.dir);
  const db = drizzlePglite({ client, schema }) as unknown as Db;
  return {
    db,
    kind: "pglite",
    migrate: () =>
      migratePglite(drizzlePglite({ client }), { migrationsFolder: MIGRATIONS_FOLDER }),
    close: () => client.close(),
  };
}

// One shared handle per server process. Kept on globalThis so dev hot-reloads don't open a
// second PGlite on the same data directory.
const globalForDb = globalThis as unknown as { __clinicDb?: DbHandle };

export function getDb(): Db {
  globalForDb.__clinicDb ??= openDb();
  return globalForDb.__clinicDb.db;
}
