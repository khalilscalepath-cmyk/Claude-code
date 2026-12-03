import { getBookableClientIds } from "@/config/client.config";
import { guarded, json } from "@/lib/agency/api";
import { bookingsBySource } from "@/lib/agency/sources";
import { getStore } from "@/lib/leads/store";

/**
 * GET /api/agency/sources?month=this|last → bookings by source for every clinic on this site
 * (SOP 10). Counts only.
 */
export function GET(request: Request) {
  return guarded(request, async () => {
    const which = new URL(request.url).searchParams.get("month") === "last" ? "last" : "this";
    const store = await getStore();
    const now = new Date();
    const clinics = await Promise.all(getBookableClientIds().map((id) => bookingsBySource(store, id, now, which)));
    return json({ ok: true, month: which, storage: store.kind, clinics });
  });
}
