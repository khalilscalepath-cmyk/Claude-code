import { getBookableClientIds } from "@/config/client.config";
import { guarded, json } from "@/lib/agency/api";
import { dispatchDue } from "@/lib/followup/dispatch";
import { getStore } from "@/lib/leads/store";

export const maxDuration = 60;

/**
 * POST /api/agency/demo/run-daily → runs the daily messages now, for showing on a call.
 * Ignores quiet hours, so it only ever records (never sends), even with WhatsApp keys set.
 */
export function POST(request: Request) {
  return guarded(request, async () => {
    const store = await getStore();
    const summary = await dispatchDue(store, { clientIds: getBookableClientIds(), quietHours: false, sandbox: true });
    console.info(`[agency] daily messages run by hand: ${summary.sent} recorded, ${summary.skipped} skipped`);
    return json({ ok: true, summary });
  });
}
