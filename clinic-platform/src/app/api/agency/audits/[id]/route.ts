import { fail, guarded, invalid, json, readJson, serializeProspect } from "@/lib/agency/api";
import { auditSchema } from "@/lib/agency/input";
import { computeLeaks } from "@/lib/agency/leaks";
import { updateProspect } from "@/lib/agency/prospects";
import { getAgencyStore } from "@/lib/agency/store";

type Ctx = { params: Promise<{ id: string }> };

/** PUT /api/agency/audits/<clinic id> → save the leak audit. A "New" clinic moves to "Audited". */
export function PUT(request: Request, { params }: Ctx) {
  return guarded(request, async () => {
    const { id } = await params;
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const audit = auditSchema.safeParse(parsed.body);
    if (!audit.success) return invalid(audit.error);
    const store = await getAgencyStore();
    let prospect = await store.prospects.get(id);
    if (!prospect) return fail("That clinic isn't in the list any more", 404);
    const now = new Date();
    const saved = await store.audits.save(id, audit.data, now);
    if (prospect.stage === "new") prospect = (await updateProspect(store, id, { stage: "audited" }, now)) ?? prospect;
    const { leaks, total } = computeLeaks(saved.data);
    return json({
      ok: true,
      audit: { data: saved.data, updatedAt: saved.updatedAt.toISOString() },
      prospect: serializeProspect(prospect),
      leaks,
      total,
    });
  });
}
