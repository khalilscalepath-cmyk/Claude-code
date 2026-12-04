import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { GET as overviewRoute } from "@/app/api/desk/overview/route";
import { POST as addRoute } from "@/app/api/desk/bookings/route";
import { POST as actionRoute } from "@/app/api/desk/bookings/[id]/route";
import { DELETE as signOut, POST as signIn } from "@/app/api/desk/session/route";
import { POST as runDaily } from "@/app/api/agency/demo/run-daily/route";
import { getClient } from "@/config/client.config";
import { activity } from "@/lib/agency/activity";
import { createSession, createSessionFor, LOCKOUT_MINUTES, MAX_FAILURES, SESSION_COOKIE, verifySession } from "@/lib/agency/auth";
import { resetAgencySandbox } from "@/lib/agency/memory-store";
import { DESK_COOKIE, DESK_SESSION, deskAccess, isDeskSignedIn } from "@/lib/desk/auth";
import { seedDeskDemo } from "@/lib/desk/seed";
import { deskMetrics, deskOverview } from "@/lib/desk/view";
import { markVisitCompleted } from "@/lib/followup/actions";
import { dispatchDue, isDemoSeed } from "@/lib/followup/dispatch";
import { getStore } from "@/lib/leads/store";
import type { Lead, Store } from "@/lib/leads/types";
import { VISIT_TEMPLATES } from "@/lib/messaging/visit-templates";
import { zonedTime } from "@/lib/zoned";
import { proxy } from "@/proxy";

delete process.env.DATABASE_URL;
delete process.env.WHATSAPP_TOKEN;
delete process.env.RESEND_API_KEY;
process.env.SITE_URL = "https://clinic.example";

const DESK_PIN = "front-desk-2468";
const AGENCY_PIN = "fern-4821-lagoon";
const dental = getClient("demo-dental");
const at = (date: string, hh: number, mm = 0) => zonedTime(date, hh * 60 + mm, "Africa/Lagos");

const req = (path: string, cookie?: string) => new NextRequest(new URL(path, "https://clinic.test"), { headers: cookie ? { cookie } : {} });
const deskCookie = async (pin = DESK_PIN) => `${DESK_COOKIE}=${(await createSessionFor(DESK_SESSION, pin)).value}`;
const agencyCookie = async (pin = AGENCY_PIN) => `${SESSION_COOKIE}=${(await createSession(pin)).value}`;

function login(pin: string, ip = "10.1.1.1") {
  return signIn(
    new Request("https://clinic.test/api/desk/session", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ pin }),
    }),
  );
}

function wipeSandbox() {
  delete (globalThis as { __sandbox?: unknown }).__sandbox;
}

beforeEach(() => {
  process.env.DESK_PIN = DESK_PIN;
  delete process.env.AGENCY_PIN;
  delete process.env.CLIENT_ID;
  delete process.env.DESK_SESSION_SECRET;
  resetAgencySandbox();
  wipeSandbox();
});
afterEach(() => {
  delete process.env.DESK_PIN;
  delete process.env.AGENCY_PIN;
  delete process.env.CLIENT_ID;
});

describe("who can open /desk", () => {
  it("doesn't exist without DESK_PIN (or, on the demo site, the agency PIN)", async () => {
    delete process.env.DESK_PIN;
    assert.equal(deskAccess().status, "off");
    for (const path of ["/desk", "/desk/login", "/api/desk/overview"]) {
      const res = await proxy(req(path));
      assert.equal(res.status, 404, path);
      assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
    }
  });

  it("is switched off with a reason when DESK_PIN is under 8 characters", async () => {
    process.env.DESK_PIN = "1234";
    const res = await proxy(req("/desk"));
    assert.equal(res.status, 503);
    assert.match(await res.text(), /at least 8 characters/);
  });

  it("sends signed-out pages to the desk PIN screen and answers the API with 401", async () => {
    const page = await proxy(req("/desk"));
    assert.equal(page.status, 307);
    assert.equal(new URL(page.headers.get("location")!).pathname, "/desk/login");
    const api = await proxy(req("/api/desk/overview"));
    assert.equal(api.status, 401);
    assert.deepEqual(await api.json(), { ok: false, error: "Sign in again", signedOut: true });
    assert.equal((await proxy(req("/desk/login"))).headers.get("x-middleware-next"), "1");
  });

  it("signs a device in for 7 days with the right PIN", async () => {
    const res = await login(DESK_PIN);
    assert.equal(res.status, 200);
    const setCookie = res.headers.get("set-cookie")!;
    assert.match(setCookie, new RegExp(`^${DESK_COOKIE}=`));
    assert.match(setCookie, /Max-Age=604800/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    assert.match(setCookie, /Secure/);
    const cookie = setCookie.split(";")[0];
    const page = await proxy(req("/desk", cookie));
    assert.equal(page.headers.get("x-middleware-next"), "1");
    assert.equal(page.headers.get("cache-control"), "private, no-store");
    assert.equal(new URL((await proxy(req("/desk/login", cookie))).headers.get("location")!).pathname, "/desk");
  });

  it("locks a device out for 15 minutes after 5 wrong tries, apart from agency sign-ins", async () => {
    for (let i = 1; i < MAX_FAILURES; i++) {
      const res = await login("wrong-pin-000", "10.2.2.2");
      assert.equal(res.status, 401);
      assert.equal((await res.json()).triesLeft, MAX_FAILURES - i);
    }
    const last = await login("wrong-pin-000", "10.2.2.2");
    assert.equal(last.status, 429);
    const locked = await login(DESK_PIN, "10.2.2.2");
    assert.equal(locked.status, 429);
    assert.match((await locked.json()).error, new RegExp(`${LOCKOUT_MINUTES} minutes`));
    assert.equal((await login(DESK_PIN, "10.3.3.3")).status, 200, "another device is not locked");
  });

  it("signs everyone out when the PIN changes, and signing out clears the cookie", async () => {
    const cookie = await deskCookie();
    process.env.DESK_PIN = "a-new-desk-pin-1";
    assert.equal(await isDeskSignedIn(req("/desk", cookie)), false);
    const out = await signOut(new Request("https://clinic.test/api/desk/session", { method: "DELETE" }));
    assert.match(out.headers.get("set-cookie")!, /Max-Age=0/);
  });

  it("keeps desk and agency cookies apart, even with the same PIN", async () => {
    process.env.DESK_PIN = AGENCY_PIN;
    const desk = await createSessionFor(DESK_SESSION, AGENCY_PIN);
    assert.equal(await verifySession(desk.value, AGENCY_PIN), false, "a desk cookie never opens the agency hub");
    process.env.CLIENT_ID = "not-the-demo";
    process.env.AGENCY_PIN = AGENCY_PIN;
    assert.equal(await isDeskSignedIn(req("/desk", `${DESK_COOKIE}=${(await createSession(AGENCY_PIN)).value}`)), false);
  });

  it("on the demo site, opens with the agency PIN when DESK_PIN isn't set", async () => {
    delete process.env.DESK_PIN;
    process.env.AGENCY_PIN = AGENCY_PIN;
    assert.equal(deskAccess().status, "agency");
    const page = await proxy(req("/desk"));
    const to = new URL(page.headers.get("location")!);
    assert.equal(to.pathname, "/agency/login");
    assert.equal(to.searchParams.get("next"), "/desk");
    assert.equal(new URL((await proxy(req("/desk/login"))).headers.get("location")!).pathname, "/agency/login");
    assert.equal((await proxy(req("/desk", await agencyCookie()))).headers.get("x-middleware-next"), "1");
    assert.equal((await login(AGENCY_PIN)).status, 409, "the desk sign-in form isn't used in this mode");
  });

  it("on the demo site, an agency session opens it alongside DESK_PIN", async () => {
    process.env.AGENCY_PIN = AGENCY_PIN;
    assert.equal(await isDeskSignedIn(req("/desk", await agencyCookie())), true);
  });

  it("on a clinic's own site, only DESK_PIN opens it (never the agency PIN)", async () => {
    process.env.CLIENT_ID = "not-the-demo";
    process.env.AGENCY_PIN = AGENCY_PIN;
    assert.equal(await isDeskSignedIn(req("/desk", await agencyCookie())), false);
    delete process.env.DESK_PIN;
    assert.equal(deskAccess().status, "off");
  });
});

let seq = 0;
async function lead(store: Store, over: Partial<Lead> = {}): Promise<Lead> {
  seq++;
  return store.leads.create({
    reference: `BSD-D${String(seq).padStart(4, "0")}`,
    clientId: "demo-dental",
    locationId: null,
    createdAt: at("2026-12-02", 9),
    source: "website",
    landingPath: null,
    utm: null,
    treatmentId: "scale-polish",
    treatmentName: "Check-up, scale and polish",
    preferredDate: "2026-12-04",
    preferredWindow: "morning",
    voucherCode: null,
    name: "Amaka Obi",
    phone: `+2348036${String(100000 + seq)}`,
    channel: "whatsapp",
    consent: true,
    consentAt: at("2026-12-02", 9),
    ...over,
  });
}

describe("the five numbers", () => {
  it("counts this month in clinic time and compares with the same days last month", async () => {
    const store = await getStore();
    const now = at("2026-12-03", 15);
    // This month: 3 requests (one at 00:30 on the 1st, Lagos time). Last month's 1st–3rd: 1.
    const a = await lead(store, { createdAt: at("2026-12-01", 0, 30) });
    await store.leads.recordResponse(a.id, a.createdAt, 4);
    const b = await lead(store, { createdAt: at("2026-12-02", 10) });
    await store.leads.recordResponse(b.id, b.createdAt, 10);
    const c = await lead(store, { createdAt: at("2026-12-03", 11) });
    await store.leads.recordResponse(c.id, c.createdAt, 6);
    await lead(store, { createdAt: at("2026-11-02", 12) });
    await lead(store, { createdAt: at("2026-11-20", 12) }); // after the same days: not compared
    await lead(store, { createdAt: at("2026-11-30", 23, 30) }); // 22:30 UTC on the 30th: still November

    // Two confirmed this month, one of them for today.
    await store.leads.update(a.id, { status: "booked", confirmedAt: at("2026-12-01", 9), appointmentAt: at("2026-12-03", 16) });
    await store.leads.update(b.id, { status: "booked", confirmedAt: at("2026-12-02", 11), appointmentAt: at("2026-12-07", 10) });

    const m = await deskMetrics(store, dental, now);
    assert.equal(m.monthLabel, "December");
    assert.equal(m.previousLabel, "November");
    assert.deepEqual(m.bookings, { value: 3, previous: 1 });
    assert.equal(m.replySeconds, 6, "median of 4, 6 and 10");
    assert.deepEqual(m.confirmed, { value: 2, today: 1 });
    assert.deepEqual(m.recalled, { value: 0, bookedAgain: 0 });
    assert.deepEqual(m.reviews, { value: 0, opened: 0 });
  });

  it("counts review requests sent and opened, and recalls that booked again", async () => {
    const store = await getStore();
    const visit = await lead(store, { status: "booked", appointmentAt: at("2026-12-02", 9), confirmedAt: at("2026-12-01", 9) });
    await markVisitCompleted(store, dental, visit.id, at("2026-12-02", 10), { delayMs: 0 });
    await dispatchDue(store, { leadId: visit.id, now: at("2026-12-02", 10, 1) });
    const reviewed = (await store.leads.get(visit.id))!;
    await store.leads.update(visit.id, { reviewOpenedAt: at("2026-12-02", 12) });

    // A past patient recalled on the 2nd who booked again on the 3rd.
    const old = await lead(store, { createdAt: at("2026-06-01", 9), status: "completed", phone: "+2348039990001" });
    await store.messages.create({
      clientId: "demo-dental", leadId: old.id, direction: "out", channel: "whatsapp", kind: "recall", to: old.phone, body: "…",
      template: null, provider: "sandbox", providerMessageId: null, status: "sandbox", error: null, createdAt: at("2026-12-02", 10),
    });
    await lead(store, { createdAt: at("2026-12-03", 9), phone: old.phone });

    const m = await deskMetrics(store, dental, at("2026-12-03", 15));
    assert.ok(reviewed.reviewCode, "the thank-you carried a review link");
    assert.deepEqual(m.reviews, { value: 1, opened: 1 });
    assert.deepEqual(m.recalled, { value: 1, bookedAgain: 1 });
  });
});

describe("the booking list", () => {
  it("puts open requests first, then today's visits; coming up and recent apart", async () => {
    const store = await getStore();
    const now = at("2026-12-03", 12);
    const request = await lead(store, { name: "Tunde Bakare", createdAt: at("2026-12-03", 11, 50) });
    const today = await lead(store, { name: "Zainab Musa", status: "booked", appointmentAt: at("2026-12-03", 9, 30), confirmedAt: at("2026-12-02", 9) });
    const later = await lead(store, { name: "Ifeoma Nwosu", status: "booked", appointmentAt: at("2026-12-05", 10), confirmedAt: at("2026-12-02", 9) });
    const done = await lead(store, { name: "Ngozi Eze", status: "completed", appointmentAt: at("2026-12-01", 10), statusChangedAt: at("2026-12-01", 11) });
    await lead(store, { name: "Old Patient", status: "completed", createdAt: at("2026-10-01", 9), appointmentAt: at("2026-10-02", 9), statusChangedAt: at("2026-10-02", 10) });

    const view = await deskOverview(store, dental, now);
    assert.deepEqual(view.feed.today.map((r) => r.id), [request.id, today.id]);
    assert.deepEqual(view.feed.upcoming.map((r) => r.id), [later.id]);
    assert.deepEqual(view.feed.recent.map((r) => r.id), [done.id]);

    const [req, visit] = view.feed.today;
    assert.equal(req.primary, "confirm");
    assert.deepEqual(req.menu, ["cancel"]);
    assert.equal(req.callUrl, `tel:${req.phone}`);
    assert.match(req.whatsappUrl, /^https:\/\/wa\.me\/234/);
    assert.equal(visit.primary, "complete", "a visit today gets Visit completed");
    assert.deepEqual(visit.menu, ["no_show", "change", "cancel"]);
    assert.equal(view.feed.upcoming[0].primary, null, "a later visit has no main button");
    assert.equal(view.today, "2026-12-03");
    assert.equal(view.days[0].label, "Today");
  });

  it("offers Undo for a minute after Visit completed, then shows what was sent", async () => {
    const store = await getStore();
    const visit = await lead(store, { status: "booked", appointmentAt: at("2026-12-03", 9), confirmedAt: at("2026-12-02", 9) });
    const tapped = at("2026-12-03", 10);
    await markVisitCompleted(store, dental, visit.id, tapped);
    let row = (await deskOverview(store, dental, new Date(tapped.getTime() + 20_000))).feed.today.find((r) => r.id === visit.id)!;
    assert.equal(row.primary, "undo");
    assert.equal(row.undoUntil, new Date(tapped.getTime() + 60_000).toISOString());
    assert.equal(row.note, "Thank-you message goes in a minute");

    await dispatchDue(store, { leadId: visit.id, now: new Date(tapped.getTime() + 62_000) });
    row = (await deskOverview(store, dental, new Date(tapped.getTime() + 70_000))).feed.today.find((r) => r.id === visit.id)!;
    assert.equal(row.primary, null);
    assert.equal(row.undoUntil, null);
    assert.equal(row.note, "Thank-you and review link sent");
  });
});

describe("desk API", () => {
  const post = (url: string, body: unknown, cookie: string) =>
    new Request(`https://clinic.test${url}`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });

  it("refuses without a desk session", async () => {
    const res = await overviewRoute(new Request("https://clinic.test/api/desk/overview"));
    assert.equal(res.status, 401);
  });

  it("adds a visit, checking the fields and the number", async () => {
    const cookie = await deskCookie();
    const bad = await addRoute(post("/api/desk/bookings", { name: "A", phone: "12", treatmentId: "", date: "x", minutes: 600, consent: true }, cookie));
    assert.equal(bad.status, 400);
    assert.ok((await bad.json()).fieldErrors.name);

    const wrongNumber = await addRoute(post("/api/desk/bookings", { name: "Musa Bello", phone: "12345678", treatmentId: "fillings", date: "2099-01-05", minutes: 600, consent: true }, cookie));
    assert.equal(wrongNumber.status, 400);
    assert.ok((await wrongNumber.json()).fieldErrors.phone);

    const ok = await addRoute(
      post("/api/desk/bookings", { name: "Musa Bello", phone: "0803 555 0123", treatmentId: "fillings", date: "2099-01-05", minutes: 600, consent: true, remindersConsent: true }, cookie),
    );
    assert.equal(ok.status, 201);
    const { id } = await ok.json();
    const saved = (await (await getStore()).leads.get(id))!;
    assert.equal(saved.phone, "+2348035550123");
    assert.equal(saved.source, "desk");
    assert.equal(saved.consentSource, "desk");
    assert.equal(saved.status, "booked");
    assert.equal(saved.remindersConsent, true);
  });

  it("never records a reminders yes without the first yes", async () => {
    const cookie = await deskCookie();
    const res = await addRoute(
      post("/api/desk/bookings", { name: "Musa Bello", phone: "0803 555 0124", treatmentId: "fillings", date: "2099-01-05", minutes: 600, consent: false, remindersConsent: true }, cookie),
    );
    const saved = (await (await getStore()).leads.get((await res.json()).id))!;
    assert.equal(saved.consent, false);
    assert.equal(saved.remindersConsent, false);
  });

  it("runs the row actions and refuses a time that has passed", async () => {
    const cookie = await deskCookie();
    const store = await getStore();
    const request = await lead(store, { createdAt: new Date() });
    const call = (body: unknown) => actionRoute(post(`/api/desk/bookings/${request.id}`, body, cookie), { params: Promise.resolve({ id: request.id }) });

    assert.equal((await call({ action: "confirm", date: "2020-01-01", minutes: 600 })).status, 400);
    assert.equal((await call({ action: "fly" })).status, 400);
    const ok = await call({ action: "confirm", date: "2099-01-05", minutes: 600 });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).status, "booked");
    assert.equal((await call({ action: "confirm", date: "2099-01-06", minutes: 600 })).status, 409, "already confirmed");
    assert.equal((await call({ action: "cancel" })).status, 200);
    assert.equal((await store.leads.get(request.id))!.status, "cancelled");

    const missing = await actionRoute(post("/api/desk/bookings/nope", { action: "cancel" }, cookie), { params: Promise.resolve({ id: "nope" }) });
    assert.equal(missing.status, 404);
  });
});

describe("demo front desk", () => {
  it("fills an empty desk once a day with [DEMO DATA] patients, for demo clinics only", async () => {
    const store = await getStore();
    const now = at("2026-12-03", 11);
    assert.equal(await seedDeskDemo(store, dental, now), true);
    assert.equal(await seedDeskDemo(store, dental, now), false, "only once");
    const view = await deskOverview(store, dental, now);
    assert.ok(view.feed.today.some((r) => r.isRequest), "new requests to confirm");
    assert.ok(view.feed.today.some((r) => r.primary === "complete"), "visits to mark completed");
    assert.ok(view.feed.upcoming.length >= 2);
    assert.ok(view.feed.recent.length >= 3);
    assert.ok(view.metrics.reviews.value >= 1);
    assert.equal(view.metrics.recalled.bookedAgain, 1);

    const live = { ...dental, mode: "live" as const };
    wipeSandbox();
    assert.equal(await seedDeskDemo(await getStore(), live, now), false, "never for a live clinic");
    assert.equal(await seedDeskDemo({ ...(await getStore()), kind: "database" }, dental, now), true, "in a database too");
  });

  it("never sends to a made-up patient, even with WhatsApp keys set", async () => {
    const store = await getStore();
    const now = at("2026-12-03", 11);
    await seedDeskDemo(store, dental, now);
    const seeded = (await store.leads.list({ clientId: dental.id, limit: 500 })).filter(isDemoSeed);
    const visit = seeded.find((l) => l.status === "booked" && l.appointmentAt && l.appointmentAt < now)!;
    await markVisitCompleted(store, dental, visit.id, now, { delayMs: 0 });

    const calls: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      throw new Error("no network in tests");
    }) as typeof fetch;
    process.env.WHATSAPP_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
    process.env.WHATSAPP_APP_SECRET = "secret";
    try {
      const summary = await dispatchDue(store, { clientIds: [dental.id], now: new Date(now.getTime() + 1000) });
      assert.ok(summary.sent >= 1);
      assert.deepEqual(calls, []);
      const thanks = await store.messages.list({ leadId: visit.id, kinds: ["review"] });
      assert.equal(thanks[0].provider, "sandbox");
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.WHATSAPP_TOKEN;
      delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      delete process.env.WHATSAPP_APP_SECRET;
    }
  });

  it("keeps the made-up patients out of the agency's live log", async () => {
    const store = await getStore();
    await seedDeskDemo(store, dental, new Date());
    const real = await lead(store, { createdAt: new Date(), name: "Real Demo Booking" });
    const log = await activity(store);
    assert.deepEqual(log.leads.map((l) => l.id), [real.id]);
    assert.ok(log.messages.every((m) => m.leadId === real.id || m.leadId === null));
  });

  it("the overview route answers with the clinic, the numbers and the list", async () => {
    process.env.AGENCY_PIN = AGENCY_PIN;
    const res = await overviewRoute(new Request("https://clinic.test/api/desk/overview?clientId=demo-medspa", { headers: { cookie: await deskCookie() } }));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "private, no-store");
    const body = await res.json();
    assert.equal(body.clinic.id, "demo-medspa");
    assert.equal(body.clinic.demo, true);
    assert.equal(body.clinics.length, 2);
    assert.ok(body.feed.today.length > 0);
    assert.equal(typeof body.metrics.bookings.value, "number");
    assert.equal(body.clinic.bookedTemplate, VISIT_TEMPLATES.booked.body);
    assert.equal(body.signIn, "pin", "signed in with the desk PIN: Sign out is shown");

    const viaAgency = await overviewRoute(new Request("https://clinic.test/api/desk/overview", { headers: { cookie: await agencyCookie() } }));
    assert.equal((await viaAgency.json()).signIn, "agency", "opened from the agency hub: no Sign out that can't sign out");
  });

  it("the hub's daily-run button records only, ignoring quiet hours", async () => {
    process.env.AGENCY_PIN = AGENCY_PIN;
    const store = await getStore();
    const visit = await lead(store, { status: "booked", appointmentAt: new Date(Date.now() - 2 * 3_600_000) });
    await markVisitCompleted(store, dental, visit.id, new Date(Date.now() - 120_000));
    const res = await runDaily(new Request("https://hub.test/api/agency/demo/run-daily", { method: "POST", headers: { cookie: await agencyCookie() } }));
    assert.equal(res.status, 200);
    const { summary } = await res.json();
    assert.ok(summary.sent >= 1);
    const thanks = await store.messages.list({ leadId: visit.id, kinds: ["review"] });
    assert.equal(thanks[0].provider, "sandbox");
  });
});

describe("templates doc", () => {
  it("has every template body exactly as the code sends it", () => {
    const doc = readFileSync(new URL("../docs/whatsapp-templates.md", import.meta.url), "utf8");
    for (const t of Object.values(VISIT_TEMPLATES)) {
      assert.ok(doc.includes(t.body), `${t.defaultName} body differs from docs/whatsapp-templates.md`);
      assert.ok(doc.includes(`\`${t.defaultName}\``), `${t.defaultName} name missing`);
      for (const b of t.buttons) assert.ok(doc.includes(b.label), `${t.defaultName} button "${b.label}" missing`);
    }
  });

  it("the SOPs use the same wording for the thank-you and missed-visit messages", () => {
    const sops = readFileSync(new URL("../docs/SOPs.md", import.meta.url), "utf8").replace(/\n> /g, " ");
    assert.ok(sops.includes("Thank you for visiting {clinic_name}, {first_name}. How was your visit?"));
    assert.ok(sops.includes("Hi {first_name}, we missed you at {clinic_name} on {day}. No problem, these things happen."));
  });
});
