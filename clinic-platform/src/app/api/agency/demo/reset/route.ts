import { fail, guarded, json } from "@/lib/agency/api";
import { resetAgencySandbox } from "@/lib/agency/memory-store";

/**
 * POST /api/agency/demo/reset → clears sandbox bookings and messages and restores the
 * [DEMO DATA] clinics. Refused when a database is connected (real records are never wiped).
 */
export function POST(request: Request) {
  return guarded(request, async () => {
    if (process.env.DATABASE_URL) return fail("A database is connected, so nothing was cleared", 409);
    delete (globalThis as { __sandbox?: unknown }).__sandbox;
    resetAgencySandbox();
    console.info("[agency] sandbox reset");
    return json({ ok: true });
  });
}
