import { rm } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { getEnv } from "@/lib/env";
import { openDb } from "../client";
import { seedSampleClinic } from "../seed";
import { assertLocalDatabase, describeTarget } from "./guard";

// Local only: wipe, migrate, seed. Refuses anything that isn't PGlite or a localhost Postgres.
assertLocalDatabase("reset");
const env = getEnv();

if (!env.DATABASE_URL) {
  await rm(env.PGLITE_DIR, { recursive: true, force: true });
}

const handle = openDb();
try {
  if (env.DATABASE_URL) {
    await handle.db.execute(sql`drop schema if exists drizzle cascade`);
    await handle.db.execute(sql`drop schema if exists public cascade`);
    await handle.db.execute(sql`create schema public`);
  }
  await handle.migrate();
  const { results } = await seedSampleClinic(handle.db);
  console.log(`Reset complete → ${describeTarget()} (${results.length} sample messages)`);
} finally {
  await handle.close();
}
