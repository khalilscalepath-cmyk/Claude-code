import { guarded } from "@/lib/agency/api";
import { computeLeaks } from "@/lib/agency/leaks";
import { agencyToday, prospectsCsv } from "@/lib/agency/prospects";
import { getAgencyStore } from "@/lib/agency/store";

/** GET /api/agency/prospects/export → clinics.csv (opens in Sheets or Excel). */
export function GET(request: Request) {
  return guarded(request, async () => {
    const store = await getAgencyStore();
    const prospects = await store.prospects.list();
    const totals: Record<string, number> = {};
    for (const a of await store.audits.list()) totals[a.prospectId] = computeLeaks(a.data).total;
    return new Response(prospectsCsv(prospects, totals), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="clinics-${agencyToday()}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  });
}
