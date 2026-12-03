import { createSessionFor, LOCKOUT_MINUTES, MAX_FAILURES, pinMatches } from "@/lib/agency/auth";
import { getAgencyStore } from "@/lib/agency/store";
import { DESK_COOKIE, DESK_SESSION, DESK_SESSION_DAYS, deskAccess } from "@/lib/desk/auth";
import { fail, json, readJson } from "@/lib/desk/api";
import { NO_STORE, perRequest } from "@/lib/http";
import { hashIp, requestIp } from "@/lib/ip";
import { crossSiteRefusal } from "@/lib/api-guard";

function cookie(request: Request, value: string, maxAgeSeconds: number): string {
  const secure = request.url.startsWith("https:") || Boolean(process.env.VERCEL);
  return [`${DESK_COOKIE}=${value}`, "Path=/", `Max-Age=${maxAgeSeconds}`, "HttpOnly", "SameSite=Strict", secure ? "Secure" : ""]
    .filter(Boolean)
    .join("; ");
}

/**
 * POST /api/desk/session  { pin } → signs this phone or tablet in to /desk for 7 days.
 * 401 wrong PIN (with tries left), 429 locked for 15 minutes after 5 wrong tries.
 */
export async function POST(request: Request) {
  await perRequest();
  const access = deskAccess();
  if (access.status === "off") return new Response("Not found", { status: 404 });
  if (access.status === "too_short") return fail("DESK_PIN is too short. Use at least 8 characters.", 503);
  if (access.status === "agency") return fail("Sign in with the agency PIN", 409);
  const refused = crossSiteRefusal(request, NO_STORE);
  if (refused) return refused;

  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  const pin = typeof (parsed.body as { pin?: unknown })?.pin === "string" ? (parsed.body as { pin: string }).pin : "";

  const now = new Date();
  // Counted apart from agency sign-ins, so a busy front desk can't lock the agency out.
  const ipHash = hashIp(`desk|${requestIp(request) ?? "unknown"}`);
  const store = await getAgencyStore();
  const failures = await store.logins.failuresSince(ipHash, new Date(now.getTime() - LOCKOUT_MINUTES * 60_000));
  if (failures >= MAX_FAILURES) {
    return fail(`Too many wrong tries. Wait ${LOCKOUT_MINUTES} minutes and try again.`, 429, { retryMinutes: LOCKOUT_MINUTES });
  }
  if (!pin || !(await pinMatches(pin, access.pin))) {
    await store.logins.record(ipHash, false, now);
    const left = MAX_FAILURES - failures - 1;
    console.info("[desk] wrong PIN");
    return left > 0
      ? fail(`That PIN isn't right. ${left} ${left === 1 ? "try" : "tries"} left.`, 401, { triesLeft: left })
      : fail(`That PIN isn't right. Wait ${LOCKOUT_MINUTES} minutes and try again.`, 429, { retryMinutes: LOCKOUT_MINUTES });
  }

  await store.logins.record(ipHash, true, now);
  const session = await createSessionFor(DESK_SESSION, access.pin, now);
  return json({ ok: true, expires: session.expires.toISOString() }, 200, {
    "Set-Cookie": cookie(request, session.value, DESK_SESSION_DAYS * 86_400),
  });
}

/** DELETE /api/desk/session → signs this device out of /desk. */
export async function DELETE(request: Request) {
  await perRequest();
  const refused = crossSiteRefusal(request, NO_STORE);
  if (refused) return refused;
  return json({ ok: true }, 200, { "Set-Cookie": cookie(request, "", 0) });
}
