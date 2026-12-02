import { getDemoClients } from "@/config/client.config";
import { guarded, json } from "@/lib/agency/api";
import { activity, setupStatus } from "@/lib/agency/activity";
import { getStore } from "@/lib/leads/store";

/** GET /api/agency/activity → recent demo bookings and messages, reply times, setup status. */
export function GET(request: Request) {
  return guarded(request, async () => {
    const store = await getStore();
    const demos = getDemoClients().map((c) => ({ clientId: c.id, slug: c.slug, name: c.clinic.name, path: `/demo/${c.slug}` }));
    return json({ ok: true, ...(await activity(store)), setup: setupStatus(), demos });
  });
}
