#!/usr/bin/env node
/**
 * Creates and updates the database tables during a production deploy, so nobody has to run
 * `npm run db:migrate` by hand. It only runs when both are true:
 *   - VERCEL_ENV is "production" (preview deploys never touch the database)
 *   - DATABASE_URL is set
 * Anything else (local builds, sandbox demos) skips it. Uses the SQL files in drizzle/.
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.VERCEL_ENV !== "production" || !process.env.DATABASE_URL) {
  console.log("Database migrations: skipped (only on production deploys with DATABASE_URL).");
  process.exit(0);
}

const { drizzle } = await import("drizzle-orm/postgres-js");
const { migrate } = await import("drizzle-orm/postgres-js/migrator");
const { default: postgres } = await import("postgres");

const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, onnotice: () => {} });
try {
  const folder = join(dirname(fileURLToPath(import.meta.url)), "..", "drizzle");
  await migrate(drizzle(sql), { migrationsFolder: folder });
  console.log("Database migrations: applied (tables are up to date).");
} catch (error) {
  console.error("Database migrations failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
