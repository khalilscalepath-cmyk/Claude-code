import { fail, json, readJson } from "@/lib/agency/api";
import { createSession, LOCKOUT_MINUTES, MAX_FAILURES, pinMatches, pinState, SESSION_COOKIE, SESSION_HOURS } from "@/lib/agency/auth";
import { getAgencyStore } from "@/lib/agency/store";
import { hashIp, requestIp } from "@/lib/ip";
import { crossSiteRefusal } from "@/lib/api-guard";
import { NO_STORE } from "@/lib/http";

function cookie(request: Request, value: string, maxAgeSeconds: number): string {
  const secure = request.url.startsWith("https:") || Boolean(process.env.VERCEL);
  return [
    `${SESSION_COOKIE}=${value}`,
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Strict",
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

/**
 * POST /api/agency/session  { pin } → signs in for 12 hours.
 * 401 wrong PIN (with tries left), 429 locked for 15 minutes after 5 wrong tries.
 */
export async function POST(request: Request) {
  const state = pinState();
  if (state.status === "off") return new Response("Not found", { status: 404 });
  if (state.status === "too_short") return fail("AGENCY_PIN is too short. Use at least 8 characters.", 503);
  const refused = crossSiteRefusal(request, NO_STORE);
  if (refused) return refused;

  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  const pin = typeof (parsed.body as { pin?: unknown })?.pin === "string" ? (parsed.body as { pin: string }).pin : "";

  const now = new Date();
  const ipHash = hashIp(requestIp(request) ?? "unknown");
  const store = await getAgencyStore();
  const since = new Date(now.getTime() - LOCKOUT_MINUTES * 60_000);
  const failures = await store.logins.failuresSince(ipHash, since);
  if (failures >= MAX_FAILURES) {
    return fail(`Too many wrong tries. Wait ${LOCKOUT_MINUTES} minutes and try again.`, 429, { retryMinutes: LOCKOUT_MINUTES });
  }

  if (!pin || !(await pinMatches(pin, state.pin))) {
    await store.logins.record(ipHash, false, now);
    const left = MAX_FAILURES - failures - 1;
    console.info("[agency] wrong PIN");
    return left > 0
      ? fail(`That PIN isn't right. ${left} ${left === 1 ? "try" : "tries"} left.`, 401, { triesLeft: left })
      : fail(`That PIN isn't right. Wait ${LOCKOUT_MINUTES} minutes and try again.`, 429, { retryMinutes: LOCKOUT_MINUTES });
  }

  await store.logins.record(ipHash, true, now);
  const session = await createSession(state.pin, now);
  return json({ ok: true, expires: session.expires.toISOString() }, 200, {
    "Set-Cookie": cookie(request, session.value, SESSION_HOURS * 3600),
  });
}

/** DELETE /api/agency/session → signs out on this device. */
export async function DELETE(request: Request) {
  const refused = crossSiteRefusal(request, NO_STORE);
  if (refused) return refused;
  return json({ ok: true }, 200, { "Set-Cookie": cookie(request, "", 0) });
}
