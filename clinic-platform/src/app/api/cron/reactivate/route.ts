import { getBookableClientIds } from "@/config/client.config";
import { dispatchDue } from "@/lib/followup/dispatch";
import { bearer, NO_STORE, perRequest, secretMatches } from "@/lib/http";
import { getStore } from "@/lib/leads/store";

/**
 * The daily messages (SOPs 3 and 4), started by Vercel Cron every morning (vercel.json:
 * 09:00 UTC = 10:00 in Lagos; on the Hobby plan it can start any time in that hour).
 * Sends everything that's due: day-before reminders, recalls, review reminders, and any
 * thank-you or missed-visit message that didn't go out at the desk. Safe to run twice.
 *
 * Vercel sends "Authorization: Bearer $CRON_SECRET". Without CRON_SECRET this route refuses
 * to run, so nobody else can start it.
 */
export const maxDuration = 60;

const MIN_CRON_SECRET_LENGTH = 16;

export async function GET(request: Request) {
  await perRequest();
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || secret.length < MIN_CRON_SECRET_LENGTH) {
    return Response.json(
      { ok: false, error: `Daily messages are off: set CRON_SECRET (${MIN_CRON_SECRET_LENGTH}+ characters) in Vercel.` },
      { status: 503, headers: NO_STORE },
    );
  }
  if (!(await secretMatches(bearer(request), secret))) {
    return Response.json({ ok: false, error: "Not allowed" }, { status: 401, headers: NO_STORE });
  }
  const started = Date.now();
  const summary = await dispatchDue(await getStore(), { now: new Date(), clientIds: getBookableClientIds() });
  // Counts only: never names or numbers.
  console.info(`[cron] daily messages: ${JSON.stringify(summary)} in ${Date.now() - started} ms`);
  return Response.json({ ok: true, ...summary }, { headers: NO_STORE });
}
