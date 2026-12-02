import { currentSettings, fail, guarded, invalid, json, readJson, serializeProspect } from "@/lib/agency/api";
import { emptyAudit } from "@/lib/agency/defaults";
import { prospectPatchSchema } from "@/lib/agency/input";
import { updateProspect } from "@/lib/agency/prospects";
import { getAgencyStore } from "@/lib/agency/store";

type Ctx = { params: Promise<{ id: string }> };

/** GET → the clinic, its audit (or a blank one with today's default numbers). */
export function GET(request: Request, { params }: Ctx) {
  return guarded(request, async () => {
    const { id } = await params;
    const store = await getAgencyStore();
    const prospect = await store.prospects.get(id);
    if (!prospect) return fail("That clinic isn't in the list any more", 404);
    const audit = await store.audits.get(id);
    const settings = await currentSettings(store);
    return json({
      ok: true,
      prospect: serializeProspect(prospect),
      audit: audit ? { data: audit.data, updatedAt: audit.updatedAt.toISOString() } : null,
      blankAudit: emptyAudit(settings.assumptions[prospect.type]),
    });
  });
}

/** PATCH → change fields, move stage (kept in the history), or { tick: { id, done } }. */
export function PATCH(request: Request, { params }: Ctx) {
  return guarded(request, async () => {
    const { id } = await params;
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const patch = prospectPatchSchema.safeParse(parsed.body);
    if (!patch.success) return invalid(patch.error);
    const store = await getAgencyStore();
    const prospect = await updateProspect(store, id, patch.data, new Date());
    if (!prospect) return fail("That clinic isn't in the list any more", 404);
    return json({ ok: true, prospect: serializeProspect(prospect) });
  });
}

/** DELETE → remove the clinic and its audit. */
export function DELETE(request: Request, { params }: Ctx) {
  return guarded(request, async () => {
    const { id } = await params;
    const store = await getAgencyStore();
    if (!(await store.prospects.remove(id))) return fail("That clinic isn't in the list any more", 404);
    console.info("[agency] clinic removed");
    return json({ ok: true });
  });
}
