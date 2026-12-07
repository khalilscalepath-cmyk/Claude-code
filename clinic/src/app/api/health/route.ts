import { getDb } from "@/db/client";
import { getEnv } from "@/lib/env";
import { canSeeHealthDetail, checkHealth } from "@/lib/health";

export const dynamic = "force-dynamic";

/**
 * Public: `{ status }` only (for uptime monitors).
 * Detail (checks, queue, config problems) needs `Authorization: Bearer $HEALTH_TOKEN`,
 * or a development/internal environment.
 */
export async function GET(request: Request) {
  const env = getEnv();
  const report = await checkHealth(getDb(), env);
  const detailed = canSeeHealthDetail(env, request.headers.get("authorization"));

  return Response.json(detailed ? report : { status: report.status }, {
    status: report.status === "down" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
