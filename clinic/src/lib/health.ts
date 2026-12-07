import { timingSafeEqual } from "node:crypto";
import { and, count, eq, lt, min, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { outboundMessages } from "@/db/schema";
import type { Env } from "./env";
import { internalRoutesEnabled } from "./internal";

/**
 * Health = can we serve, and is the message queue moving?
 * - down:      the database doesn't answer → 503
 * - degraded:  serving, but something needs a person (queue behind, config incomplete)
 */

export type HealthStatus = "ok" | "degraded" | "down";

export type HealthReport = {
  status: HealthStatus;
  at: string;
  version: string;
  checks: {
    database: { ok: boolean; latencyMs: number | null; error?: string };
    config: { ok: boolean; problems: string[] };
    queue: {
      ok: boolean;
      /** Held messages whose time has passed by more than the grace period. */
      overdue: number;
      oldestOverdueMinutes: number | null;
      /** Rows stuck mid-send (process died between recording and delivering). */
      stuckSending: number;
    };
  };
};

const OVERDUE_GRACE_MS = 2 * 60_000;
const STUCK_MS = 5 * 60_000;

export function configProblems(env: Env): string[] {
  if (env.NODE_ENV !== "production") return [];
  const problems: string[] = [];
  if (!env.DATABASE_URL) problems.push("DATABASE_URL is not set");
  if (new URL(env.APP_URL).hostname === "localhost") problems.push("APP_URL points at localhost");
  if (env.MESSAGING_PROVIDER === "dev")
    problems.push("MESSAGING_PROVIDER is 'dev' (nothing is delivered)");
  if (!env.HEALTH_TOKEN) problems.push("HEALTH_TOKEN is not set");
  if (env.SENDING_PAUSED) problems.push("SENDING_PAUSED is on");
  return problems;
}

export async function checkHealth(db: Db, env: Env, now = new Date()): Promise<HealthReport> {
  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local";
  const problems = configProblems(env);

  const started = performance.now();
  try {
    await db.execute(sql`select 1`);
  } catch (error) {
    return {
      status: "down",
      at: now.toISOString(),
      version,
      checks: {
        database: {
          ok: false,
          latencyMs: null,
          error: error instanceof Error ? error.name : "Error",
        },
        config: { ok: problems.length === 0, problems },
        queue: { ok: false, overdue: 0, oldestOverdueMinutes: null, stuckSending: 0 },
      },
    };
  }
  const latencyMs = Math.round(performance.now() - started);

  const overdueBefore = new Date(now.getTime() - OVERDUE_GRACE_MS).toISOString();
  const stuckBefore = new Date(now.getTime() - STUCK_MS).toISOString();
  const [overdue] = await db
    .select({ n: count(), oldest: min(outboundMessages.notBefore) })
    .from(outboundMessages)
    .where(
      and(
        eq(outboundMessages.status, "deferred"),
        lt(outboundMessages.notBefore, sql`${overdueBefore}::timestamptz`),
      ),
    );
  const [stuck] = await db
    .select({ n: count() })
    .from(outboundMessages)
    .where(
      and(
        eq(outboundMessages.status, "sending"),
        lt(outboundMessages.updatedAt, sql`${stuckBefore}::timestamptz`),
      ),
    );

  const oldest = overdue?.oldest ? new Date(overdue.oldest) : null;
  const queue = {
    ok: (overdue?.n ?? 0) === 0 && (stuck?.n ?? 0) === 0,
    overdue: overdue?.n ?? 0,
    oldestOverdueMinutes: oldest ? Math.floor((now.getTime() - oldest.getTime()) / 60_000) : null,
    stuckSending: stuck?.n ?? 0,
  };

  const config = { ok: problems.length === 0, problems };
  return {
    status: queue.ok && config.ok ? "ok" : "degraded",
    at: now.toISOString(),
    version,
    checks: { database: { ok: true, latencyMs }, config, queue },
  };
}

/**
 * Who sees the full report: internal environments, or a caller presenting
 * `Authorization: Bearer $HEALTH_TOKEN`. Everyone else gets `{ status }` only.
 */
export function canSeeHealthDetail(env: Env, authorization: string | null): boolean {
  if (internalRoutesEnabled(env)) return true;
  if (!authorization || !env.HEALTH_TOKEN) return false;
  const given = Buffer.from(authorization.replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(env.HEALTH_TOKEN);
  return given.length === want.length && timingSafeEqual(given, want);
}
