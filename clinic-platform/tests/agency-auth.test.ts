import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { DELETE, POST } from "@/app/api/agency/session/route";
import { GET as listProspects } from "@/app/api/agency/prospects/route";
import {
  createSession,
  LOCKOUT_MINUTES,
  MAX_FAILURES,
  pinMatches,
  pinState,
  readCookie,
  SESSION_COOKIE,
  verifySession,
} from "@/lib/agency/auth";
import { resetAgencySandbox } from "@/lib/agency/memory-store";
import { proxy } from "@/proxy";

delete process.env.DATABASE_URL;
const PIN = "fern-4821-lagoon";
let ipCounter = 0;
const nextIp = () => `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

function login(pin: string, ip = "10.9.9.9") {
  return POST(
    new Request("https://hub.test/api/agency/session", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ pin }),
    }),
  );
}

async function cookieFor(pin = PIN) {
  return `${SESSION_COOKIE}=${(await createSession(pin)).value}`;
}

beforeEach(() => {
  process.env.AGENCY_PIN = PIN;
  delete process.env.AGENCY_SESSION_SECRET;
  resetAgencySandbox();
});
afterEach(() => {
  delete process.env.AGENCY_PIN;
});

describe("PIN state", () => {
  it("is off without AGENCY_PIN, too short under 8 characters, on otherwise", () => {
    delete process.env.AGENCY_PIN;
    assert.equal(pinState().status, "off");
    process.env.AGENCY_PIN = "   ";
    assert.equal(pinState().status, "off");
    process.env.AGENCY_PIN = "1234567";
    assert.equal(pinState().status, "too_short");
    process.env.AGENCY_PIN = "12345678";
    assert.deepEqual(pinState(), { status: "on", pin: "12345678" });
  });

  it("matches the PIN exactly (spaces around it are ignored)", async () => {
    assert.equal(await pinMatches(PIN, PIN), true);
    assert.equal(await pinMatches(` ${PIN} `, PIN), true);
    assert.equal(await pinMatches(PIN.toUpperCase(), PIN), false);
    assert.equal(await pinMatches("", PIN), false);
  });
});

describe("session cookie", () => {
  it("is valid for 12 hours and then expires", async () => {
    const now = new Date("2026-12-02T09:00:00Z");
    const { value, expires } = await createSession(PIN, now);
    assert.equal(expires.toISOString(), "2026-12-02T21:00:00.000Z");
    assert.equal(await verifySession(value, PIN, now), true);
    assert.equal(await verifySession(value, PIN, new Date("2026-12-02T20:59:00Z")), true);
    assert.equal(await verifySession(value, PIN, new Date("2026-12-02T21:00:01Z")), false);
  });

  it("is refused when tampered with, or after the PIN changes", async () => {
    const { value } = await createSession(PIN);
    const [expires, sig] = value.split(".");
    assert.equal(await verifySession(`${Number(expires) + 3_600_000}.${sig}`, PIN), false);
    assert.equal(await verifySession(`${expires}.${sig.slice(0, -2)}xx`, PIN), false);
    assert.equal(await verifySession(value, "a-new-pin-9999"), false);
    assert.equal(await verifySession("garbage", PIN), false);
    assert.equal(await verifySession(null, PIN), false);
  });

  it("depends on AGENCY_SESSION_SECRET when set", async () => {
    const { value } = await createSession(PIN);
    process.env.AGENCY_SESSION_SECRET = "rotate-me";
    assert.equal(await verifySession(value, PIN), false);
  });

  it("reads one cookie from a header", () => {
    assert.equal(readCookie("a=1; agency_session=abc.def; b=2", SESSION_COOKIE), "abc.def");
    assert.equal(readCookie("a=1", SESSION_COOKIE), null);
    assert.equal(readCookie(null, SESSION_COOKIE), null);
  });
});

describe("POST /api/agency/session", () => {
  it("signs in with the right PIN: http-only, strict, secure cookie for 12 hours", async () => {
    const res = await login(PIN, nextIp());
    assert.equal(res.status, 200);
    const cookie = res.headers.get("set-cookie") ?? "";
    assert.match(cookie, /^agency_session=\d+\.[\w-]+;/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /Max-Age=43200/);
    assert.equal(res.headers.get("cache-control"), "private, no-store");
  });

  it("counts down wrong tries, then locks the device out for 15 minutes", async () => {
    const ip = nextIp();
    for (let i = 1; i < MAX_FAILURES; i++) {
      const res = await login("wrong-pin-000", ip);
      assert.equal(res.status, 401);
      assert.equal((await res.json()).triesLeft, MAX_FAILURES - i);
    }
    const fifth = await login("wrong-pin-000", ip);
    assert.equal(fifth.status, 429);
    // Even the right PIN is refused while locked.
    const locked = await login(PIN, ip);
    assert.equal(locked.status, 429);
    assert.equal((await locked.json()).retryMinutes, LOCKOUT_MINUTES);
    // Another device is not affected.
    assert.equal((await login(PIN, nextIp())).status, 200);
  });

  it("is 404 when the hub is off and 503 when the PIN is too short", async () => {
    delete process.env.AGENCY_PIN;
    assert.equal((await login("anything")).status, 404);
    process.env.AGENCY_PIN = "short";
    assert.equal((await login("short")).status, 503);
  });

  it("DELETE clears the cookie", async () => {
    const res = await DELETE(new Request("https://hub.test/api/agency/session", { method: "DELETE" }));
    assert.match(res.headers.get("set-cookie") ?? "", /^agency_session=;.*Max-Age=0/);
  });
});

describe("API routes check the session themselves", () => {
  it("401 without a cookie, 200 with a valid one", async () => {
    const denied = await listProspects(new Request("https://hub.test/api/agency/prospects"));
    assert.equal(denied.status, 401);
    assert.equal((await denied.json()).signedOut, true);
    const ok = await listProspects(new Request("https://hub.test/api/agency/prospects", { headers: { cookie: await cookieFor() } }));
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("x-robots-tag"), "noindex, nofollow");
  });

  it("404 when AGENCY_PIN is not set, even with an old cookie", async () => {
    const cookie = await cookieFor();
    delete process.env.AGENCY_PIN;
    const res = await listProspects(new Request("https://hub.test/api/agency/prospects", { headers: { cookie } }));
    assert.equal(res.status, 404);
  });
});

describe("proxy", () => {
  const req = (path: string, cookie?: string) => new NextRequest(`https://hub.test${path}`, { headers: cookie ? { cookie } : {} });

  it("hides the hub completely without AGENCY_PIN", async () => {
    delete process.env.AGENCY_PIN;
    for (const path of ["/agency", "/agency/login", "/api/agency/prospects"]) {
      const res = await proxy(req(path));
      assert.equal(res.status, 404, path);
      assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
    }
  });

  it("switches the hub off with a reason when the PIN is too short", async () => {
    process.env.AGENCY_PIN = "1234";
    const res = await proxy(req("/agency"));
    assert.equal(res.status, 503);
    assert.match(await res.text(), /at least 8 characters/);
  });

  it("sends signed-out pages to the PIN screen, keeping where they were going", async () => {
    const res = await proxy(req("/agency/prospects?id=abc"));
    assert.equal(res.status, 307);
    const to = new URL(res.headers.get("location")!);
    assert.equal(to.pathname, "/agency/login");
    assert.equal(to.searchParams.get("next"), "/agency/prospects?id=abc");
    assert.equal(new URL((await proxy(req("/agency"))).headers.get("location")!).search, "");
  });

  it("answers signed-out API calls with 401 JSON", async () => {
    const res = await proxy(req("/api/agency/activity"));
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { ok: false, error: "Sign in again", signedOut: true });
  });

  it("lets the PIN screen and sign-in through, and signed-in visitors everywhere", async () => {
    assert.equal((await proxy(req("/agency/login"))).headers.get("x-middleware-next"), "1");
    assert.equal((await proxy(req("/api/agency/session"))).headers.get("x-middleware-next"), "1");
    const cookie = await cookieFor();
    const page = await proxy(req("/agency/audit?id=1", cookie));
    assert.equal(page.headers.get("x-middleware-next"), "1");
    assert.equal(page.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(page.headers.get("cache-control"), "private, no-store");
    const back = await proxy(req("/agency/login", cookie));
    assert.equal(new URL(back.headers.get("location")!).pathname, "/agency");
  });

  it("treats a cookie from an old PIN as signed out", async () => {
    const cookie = await cookieFor("the-old-pin-111");
    assert.equal((await proxy(req("/agency", cookie))).status, 307);
  });
});
