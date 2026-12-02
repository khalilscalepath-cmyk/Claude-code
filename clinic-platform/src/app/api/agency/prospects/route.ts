import { guarded, invalid, json, readJson, serializeProspect } from "@/lib/agency/api";
import { prospectInputSchema } from "@/lib/agency/input";
import { computeLeaks } from "@/lib/agency/leaks";
import { createProspect } from "@/lib/agency/prospects";
import { getAgencyStore } from "@/lib/agency/store";
import { z } from "zod";

/** GET /api/agency/prospects → every clinic, plus each audit's ₦ total. */
export function GET(request: Request) {
  return guarded(request, async () => {
    const store = await getAgencyStore();
    const prospects = await store.prospects.list();
    const audits = await store.audits.list();
    const leakTotals: Record<string, number> = {};
    for (const a of audits) leakTotals[a.prospectId] = computeLeaks(a.data).total;
    return json({ ok: true, storage: store.kind, prospects: prospects.map(serializeProspect), leakTotals });
  });
}

const bulkSchema = z.object({ prospects: z.array(prospectInputSchema).min(1).max(200) });

/** POST /api/agency/prospects  one clinic, or { prospects: [...] } from a pasted list. */
export function POST(request: Request) {
  return guarded(request, async () => {
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const now = new Date();
    const store = await getAgencyStore();
    if (parsed.body && typeof parsed.body === "object" && "prospects" in parsed.body) {
      const bulk = bulkSchema.safeParse(parsed.body);
      if (!bulk.success) return invalid(bulk.error);
      const created = [];
      for (const input of bulk.data.prospects) created.push(await createProspect(store, input, now));
      console.info(`[agency] ${created.length} clinics added`);
      return json({ ok: true, prospects: created.map(serializeProspect) }, 201);
    }
    const one = prospectInputSchema.safeParse(parsed.body);
    if (!one.success) return invalid(one.error);
    const prospect = await createProspect(store, one.data, now);
    console.info("[agency] clinic added");
    return json({ ok: true, prospect: serializeProspect(prospect) }, 201);
  });
}
