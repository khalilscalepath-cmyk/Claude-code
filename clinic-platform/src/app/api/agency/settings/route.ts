import { z } from "zod";
import { currentSettings, guarded, invalid, json, readJson } from "@/lib/agency/api";
import { DEFAULT_ASSUMPTIONS } from "@/lib/agency/defaults";
import { assumptionsSchema } from "@/lib/agency/input";
import { getAgencyStore } from "@/lib/agency/store";

/** GET → the default numbers behind new audits' ₦ estimates, per clinic type. */
export function GET(request: Request) {
  return guarded(request, async () => {
    const store = await getAgencyStore();
    const saved = await store.settings.get();
    return json({ ok: true, settings: await currentSettings(store), placeholders: !saved, factory: DEFAULT_ASSUMPTIONS });
  });
}

const settingsSchema = z.object({ assumptions: z.object({ dental: assumptionsSchema, medspa: assumptionsSchema }) });

/** PUT { assumptions: { dental, medspa } } → new defaults (existing audits keep their own numbers). */
export function PUT(request: Request) {
  return guarded(request, async () => {
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const settings = settingsSchema.safeParse(parsed.body);
    if (!settings.success) return invalid(settings.error);
    const store = await getAgencyStore();
    await store.settings.set(settings.data);
    return json({ ok: true, settings: settings.data, placeholders: false });
  });
}
