import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Db = ReturnType<typeof drizzle<typeof schema>>;
const globalForDb = globalThis as unknown as { __db?: Db };

/** Postgres connection, or null when DATABASE_URL isn't set (sandbox mode). */
export function getDb(): Db | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!globalForDb.__db) {
    // prepare:false works with pooled connections (Neon, Supabase, PgBouncer).
    // max:1 because each serverless instance handles one request at a time.
    // connect_timeout: give up on an unreachable database after 10 s instead of hanging.
    // idle_timeout / max_lifetime: let the pooler recycle connections a paused instance left open.
    const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 10, idle_timeout: 20, max_lifetime: 60 * 30 });
    globalForDb.__db = drizzle(sql, { schema });
  }
  return globalForDb.__db;
}
