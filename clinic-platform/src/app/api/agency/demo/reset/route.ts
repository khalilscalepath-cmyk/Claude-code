import { getDemoClients } from "@/config/client.config";
import { fail, guarded, json } from "@/lib/agency/api";
import { resetAgencySandbox } from "@/lib/agency/memory-store";
import { getStore } from "@/lib/leads/store";

/**
 * POST /api/agency/demo/reset → a clean demo before a call.
 *
 * Sandbox: clears every booking and message and restores the [DEMO DATA] clinics on the hub.
 * Database: deletes the bookings, messages and queued messages of the demo clinics only (the
 * clinics marked mode "demo" on this site). Clinics on the hub, audits, settings, sign-ins and
 * opt-outs stay, and nothing of a live clinic is ever touched. The next desk load brings back
 * the [DEMO DATA] patients.
 */
export function POST(request: Request) {
  return guarded(request, async () => {
    if (!process.env.DATABASE_URL) {
      delete (globalThis as { __sandbox?: unknown }).__sandbox;
      resetAgencySandbox();
      console.info("[agency] sandbox reset");
      return json({ ok: true, storage: "sandbox" });
    }
    const clientIds = getDemoClients().map((c) => c.id);
    if (clientIds.length === 0) return fail("This site has no demo clinics, so nothing was cleared", 409);
    const store = await getStore();
    const cleared = await store.clearBookings({ clientIds });
    console.info("[agency] demo bookings cleared", cleared);
    return json({ ok: true, storage: "database", cleared });
  });
}
