import { getDemoClients } from "@/config/client.config";
import { deskClient, deskGuarded, fail, json } from "@/lib/desk/api";
import { deskSignIn } from "@/lib/desk/auth";
import { VISIT_TEMPLATES } from "@/lib/messaging/visit-templates";
import { seedDeskDemo } from "@/lib/desk/seed";
import { deskOverview } from "@/lib/desk/view";
import { runAfter } from "@/lib/defer";
import { dispatchDue } from "@/lib/followup/dispatch";
import { getStore } from "@/lib/leads/store";
import { themeStyle } from "@/lib/theme";

/**
 * GET /api/desk/overview?clientId= → the five numbers and the booking list for the front
 * desk. Also sends anything due for this clinic (a backstop for the 1-minute thank-you if
 * the server was busy), and on the demo site fills an empty sandbox with [DEMO DATA].
 */
export function GET(request: Request) {
  return deskGuarded(request, async () => {
    const url = new URL(request.url);
    const client = deskClient(url.searchParams.get("clientId"));
    if (!client) return fail("No clinic is set up on this site", 404);
    const store = await getStore();
    const now = new Date();
    await seedDeskDemo(store, client, now);
    runAfter(() => dispatchDue(store, { clientIds: [client.id], now: new Date(), limit: 50, budgetMs: 20_000 }));

    const overview = await deskOverview(store, client, now);
    const demos = getDemoClients();
    return json({
      ok: true,
      clinic: {
        id: client.id,
        name: client.clinic.name,
        category: client.category,
        demo: client.mode === "demo",
        locale: client.locale,
        timeZone: client.timeZone,
        address: client.clinic.address,
        mapsUrl: client.clinic.mapsUrl,
        bookedTemplate: VISIT_TEMPLATES.booked.body,
        theme: themeStyle(client.theme),
        treatments: client.services.map((s) => ({ id: s.id, name: s.name })),
      },
      clinics: demos.map((c) => ({ id: c.id, name: c.clinic.name })),
      storage: store.kind,
      /** "pin": signed in with DESK_PIN (Sign out shown); "agency": opened with the agency session on the demo site. */
      signIn: (await deskSignIn(request)) ?? "pin",
      ...overview,
    });
  });
}
