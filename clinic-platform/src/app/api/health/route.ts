import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { NO_STORE, perRequest } from "@/lib/http";
import { logFailure } from "@/lib/log";

/**
 * GET /api/health → for an uptime monitor (UptimeRobot, Better Stack…).
 * 200 when the site works; 503 when the database is set but can't be reached.
 * Says nothing private: no settings, no clinic or patient details, no error text.
 */
export async function GET() {
  await perRequest();
  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local";
  const db = getDb();
  let database: "ok" | "unreachable" | "not used" = "not used";
  if (db) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        db.execute(sql`select 1`),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("health check timed out after 5 s")), 5_000);
        }),
      ]);
      database = "ok";
    } catch (error) {
      logFailure("health", "database check", error);
      database = "unreachable";
    } finally {
      clearTimeout(timer);
    }
  }
  const ok = database !== "unreachable";
  return Response.json({ ok, version, database }, { status: ok ? 200 : 503, headers: NO_STORE });
}
