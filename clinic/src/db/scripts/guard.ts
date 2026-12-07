import { getEnv } from "@/lib/env";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "postgres"]);

/** Destructive scripts (reset, seed) only ever run against a local database. */
export function assertLocalDatabase(action: string): void {
  const env = getEnv();
  if (env.NODE_ENV === "production") {
    throw new Error(`${action} refused: NODE_ENV is production`);
  }
  if (!env.DATABASE_URL) return; // embedded PGlite
  const host = new URL(env.DATABASE_URL).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`${action} refused: database host is not local`);
  }
}

export function describeTarget(): string {
  const env = getEnv();
  if (!env.DATABASE_URL) return `PGlite (${env.PGLITE_DIR})`;
  return `Postgres (${new URL(env.DATABASE_URL).hostname})`;
}
