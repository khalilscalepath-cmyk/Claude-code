/**
 * Milestone 5: what happens when things go wrong. WhatsApp busy or saying no, a booking sent
 * twice, two front-desk devices tapping the same booking, and the awkward days (closed today,
 * nothing booked yet, the first of the month).
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { POST as actionRoute } from "@/app/api/desk/bookings/[id]/route";
import { getClient } from "@/config/client.config";
import { createSessionFor } from "@/lib/agency/auth";
import { resetAgencySandbox } from "@/lib/agency/memory-store";
import { ALREADY_DONE, runDeskAction, type DeskAction } from "@/lib/desk/act";
import { DESK_COOKIE, DESK_SESSION } from "@/lib/desk/auth";
import { deliveryAlert, deskMetrics, deskOverview, MANAGER_EMAIL_FAILED, openDays, WHATSAPP_FAILED, type DeskRow } from "@/lib/desk/view";
import { confirmBooking, markNoShow, markVisitCompleted, UNDO_MS } from "@/lib/followup/actions";
import { dispatchDue } from "@/lib/followup/dispatch";
import { getStore } from "@/lib/leads/store";
import { DUPLICATE_WINDOW_MS, submitLead } from "@/lib/leads/submit";
import type { Lead, LeadStatus, Store } from "@/lib/leads/types";
import { classifySendError, MAX_RETRIES, nextRetryAt, RETRY_MINUTES } from "@/lib/messaging/failures";
import { WhatsAppError } from "@/lib/messaging/whatsapp";
import { zonedTime } from "@/lib/zoned";

delete process.env.DATABASE_URL;
delete process.env.RESEND_API_KEY;
process.env.SITE_URL = "https://clinic.example";

const dental = getClient("demo-dental");
const LAGOS = "Africa/Lagos";
const at = (date: string, hh: number, mm = 0) => zonedTime(date, hh * 60 + mm, LAGOS);
const plus = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);
/** Wednesday 2 Dec 2026, 10am in Abuja: the clinic is open. */
const WED_10AM = at("2026-12-02", 10);
const TOMORROW_10AM = { date: "2026-12-03", minutes: 600 };

let seq = 0;
const phone = () => `+2348036${String(100000 + seq++)}`;

async function newLead(store: Store, over: Partial<Lead> = {}): Promise<Lead> {
  return store.leads.create({
    reference: `BSD-R${String(seq++).padStart(4, "0")}`,
    clientId: dental.id,
    locationId: null,
    createdAt: plus(WED_10AM, -5),
    source: "website",
    landingPath: "/",
    utm: null,
    treatmentId: "scale-polish",
    treatmentName: "Check-up, scale and polish",
    preferredDate: "2026-12-03",
    preferredWindow: "morning",
    voucherCode: null,
    name: "Amaka Obi",
    phone: phone(),
    channel: "whatsapp",
    consent: true,
    consentAt: WED_10AM,
    ...over,
  });
}

function booking(number: string, over: Record<string, unknown> = {}) {
  return {
    clientId: dental.id,
    treatmentId: "scale-polish",
    preferredDate: "2026-12-03",
    preferredWindow: "morning",
    name: "Amaka Obi",
    phone: number,
    consent: true,
    startedAt: WED_10AM.getTime() - 30_000,
    ...over,
  };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const busy = () => json({ error: { message: "Service temporarily unavailable", code: 133004 } }, 503);
const notOnWhatsApp = () => json({ error: { message: "(#131026) Message undeliverable", code: 131026 } }, 400);
let wamid = 0;
const accepted = () => json({ messages: [{ id: `wamid.${++wamid}` }] });

/** WhatsApp answers in turn from `answers`; the last answer repeats. */
function whatsapp(...answers: (() => Response)[]) {
  let call = 0;
  const calls: string[] = [];
  mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(String(url));
    return answers[Math.min(call++, answers.length - 1)]();
  });
  return calls;
}

function wipe() {
  delete (globalThis as { __sandbox?: unknown }).__sandbox;
}

let store: Store;
beforeEach(async () => {
  wipe();
  store = await getStore();
});

describe("sorting WhatsApp failures", () => {
  it("tries again when WhatsApp is busy, slow or unreachable", () => {
    assert.equal(classifySendError(new WhatsAppError("busy", 133004, 503)).retry, true);
    assert.equal(classifySendError(new WhatsAppError("throughput", 130429, 400)).retry, true);
    assert.equal(classifySendError(new WhatsAppError("too many to this number", 131056, 400)).retry, true);
    assert.equal(classifySendError(new WhatsAppError("WhatsApp returned HTTP 502", undefined, 502)).retry, true);
    assert.equal(classifySendError(new WhatsAppError("WhatsApp returned HTTP 429", undefined, 429)).retry, true);
    assert.deepEqual(classifySendError(new DOMException("timed out", "TimeoutError")), { retry: true, kind: "timeout" });
    assert.deepEqual(classifySendError(new TypeError("fetch failed")), { retry: true, kind: "network" });
  });

  it("stops when trying again would get the same answer", () => {
    for (const code of [131026, 131047, 131050, 132000, 132001, 132015, 190, 100, 368]) {
      assert.equal(classifySendError(new WhatsAppError("no", code, 400)).retry, false, `code ${code}`);
    }
    assert.equal(classifySendError(new WhatsAppError("WhatsApp returned HTTP 400", undefined, 400)).retry, false);
    assert.equal(classifySendError(new WhatsAppError("WhatsApp did not return a message id")).retry, false);
    assert.equal(classifySendError(new Error("something odd")).retry, false);
  });

  it("spaces 3 more tries over about 30 minutes", () => {
    assert.equal(MAX_RETRIES, 3);
    assert.equal(RETRY_MINUTES.reduce((a, b) => a + b, 0), 30);
    assert.deepEqual([0, 1, 2].map((n) => (nextRetryAt(n, WED_10AM)!.getTime() - WED_10AM.getTime()) / 60_000), [2, 8, 20]);
    assert.equal(nextRetryAt(3, WED_10AM), null);
  });
});

describe("visit messages when WhatsApp is busy", () => {
  beforeEach(() => {
    process.env.WHATSAPP_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "123456789";
  });
  afterEach(() => {
    mock.restoreAll();
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  });

  async function bookedRequest() {
    const lead = await newLead(store);
    const result = await confirmBooking(store, dental, lead.id, TOMORROW_10AM, WED_10AM);
    assert.ok(result.ok);
    return lead;
  }
  const bookedRow = async (leadId: string) => (await store.scheduled.list({ leadId, kinds: ["booked"] }))[0];
  const alertFor = async (lead: Lead) =>
    deliveryAlert((await store.leads.get(lead.id))!, await store.scheduled.list({ leadId: lead.id }), await store.messages.list({ leadId: lead.id, limit: 100 }));

  it("tries 3 more times over 30 minutes, then tells the front desk to call", async () => {
    const lead = await bookedRequest();
    const calls = whatsapp(busy);
    let now = WED_10AM;
    for (const wait of [2, 8, 20]) {
      const summary = await dispatchDue(store, { leadId: lead.id, now });
      assert.equal(summary.waiting, 1);
      assert.equal(summary.reasons["WhatsApp busy, trying again"], 1);
      const row = await bookedRow(lead.id);
      assert.equal(row.status, "queued");
      assert.equal(row.dueAt.getTime(), plus(now, wait).getTime());
      assert.equal(await alertFor(lead), null, "nothing to do while another try is queued");
      now = plus(now, wait);
    }
    const last = await dispatchDue(store, { leadId: lead.id, now });
    assert.equal(last.failed, 1);
    const row = await bookedRow(lead.id);
    assert.equal(row.status, "failed");
    assert.equal(row.reason, "WhatsApp still busy after 3 more tries");
    assert.equal(calls.length, 4, "the first try and 3 more");
    assert.equal(await alertFor(lead), WHATSAPP_FAILED);

    // Nothing more is sent on later runs.
    await dispatchDue(store, { leadId: lead.id, now: plus(now, 60) });
    assert.equal(calls.length, 4);

    // Once a later message goes through (the time is changed), the warning goes.
    mock.restoreAll();
    whatsapp(accepted);
    const moved = await runDeskAction(store, dental, lead.id, { action: "change", date: "2026-12-04", minutes: 600 }, plus(now, 61));
    assert.ok(moved.ok);
    await dispatchDue(store, { leadId: lead.id, now: plus(now, 61) });
    assert.equal(await alertFor(lead), null);
  });

  it("stops at once when WhatsApp says no for good, and shows it on the desk", async () => {
    const lead = await bookedRequest();
    const calls = whatsapp(notOnWhatsApp);
    const summary = await dispatchDue(store, { leadId: lead.id, now: WED_10AM });
    assert.equal(summary.failed, 1);
    assert.equal(calls.length, 1);
    assert.equal((await bookedRow(lead.id)).reason, "WhatsApp did not accept the message");
    const overview = await deskOverview(store, dental, WED_10AM);
    const row = [...overview.feed.today, ...overview.feed.upcoming].find((r) => r.id === lead.id)!;
    assert.equal(row.alert, WHATSAPP_FAILED);
  });

  it("succeeds on a later try and leaves no warning", async () => {
    const lead = await bookedRequest();
    whatsapp(busy, accepted);
    await dispatchDue(store, { leadId: lead.id, now: WED_10AM });
    const summary = await dispatchDue(store, { leadId: lead.id, now: plus(WED_10AM, 2) });
    assert.equal(summary.sent, 1);
    assert.equal((await bookedRow(lead.id)).status, "sent");
    assert.equal(await alertFor(lead), null);
  });
});

describe("the instant confirmation when WhatsApp is busy", () => {
  beforeEach(() => {
    process.env.WHATSAPP_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "123456789";
  });
  afterEach(() => {
    mock.restoreAll();
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  });

  const alertEmail = async (leadId: string) => (await store.messages.list({ leadId, kinds: ["clinic_alert"], limit: 5 }))[0];

  it("queues another try in 2 minutes, which goes out even late in the evening", async () => {
    const calls = whatsapp(busy, accepted);
    const evening = at("2026-12-02", 21, 30);
    const result = await submitLead(booking(phone()), { now: evening });
    assert.equal(result.status, 201);
    assert.ok(result.body.ok && result.body.message);
    if (!result.body.ok) return;
    assert.equal(result.body.message!.status, "failed");
    const leadId = result.body.lead.id;
    const [row] = await store.scheduled.list({ leadId, kinds: ["confirmation"] });
    assert.equal(row.status, "queued");
    assert.equal(row.dueAt.getTime(), plus(evening, 2).getTime());
    assert.match((await alertEmail(leadId)).body, /try again over the next 30 minutes/);

    // Quiet hours (after 8pm) hold visit messages, not the answer to a request just sent.
    const summary = await dispatchDue(store, { now: plus(evening, 2), clientIds: [dental.id] });
    assert.equal(summary.sent, 1);
    assert.equal(summary.byKind.confirmation, 1);
    assert.equal(calls.length, 2);
    const lead = (await store.leads.get(leadId))!;
    assert.equal(lead.responseSeconds, 120, "the reply time counts the wait honestly");
    assert.equal((await store.scheduled.list({ leadId, kinds: ["confirmation"] }))[0].status, "sent");
  });

  it("doesn't queue anything when WhatsApp says no for good: the email and the desk say call them", async () => {
    whatsapp(notOnWhatsApp);
    const result = await submitLead(booking(phone()), { now: WED_10AM });
    assert.ok(result.body.ok);
    if (!result.body.ok) return;
    const leadId = result.body.lead.id;
    assert.equal((await store.scheduled.list({ leadId })).length, 0);
    assert.match((await alertEmail(leadId)).body, /WhatsApp didn't go through\. Call them\./);
    const overview = await deskOverview(store, dental, WED_10AM);
    assert.equal(overview.feed.today.find((r) => r.id === leadId)?.alert, WHATSAPP_FAILED);
  });

  it("drops the extra try once the front desk has confirmed the booking", async () => {
    whatsapp(busy, accepted);
    const result = await submitLead(booking(phone()), { now: WED_10AM });
    assert.ok(result.body.ok);
    if (!result.body.ok) return;
    const leadId = result.body.lead.id;
    assert.ok((await confirmBooking(store, dental, leadId, TOMORROW_10AM, plus(WED_10AM, 1))).ok);
    const summary = await dispatchDue(store, { leadId, now: plus(WED_10AM, 2) });
    assert.equal(summary.reasons["front desk already took it from here"], 1);
    assert.equal(summary.byKind.booked, 1, "the booked message goes instead");
  });

  it("gives up on the confirmation after 2 hours: by then the front desk calls", async () => {
    whatsapp(busy);
    const result = await submitLead(booking(phone()), { now: WED_10AM });
    assert.ok(result.body.ok);
    if (!result.body.ok) return;
    const leadId = result.body.lead.id;
    const summary = await dispatchDue(store, { leadId, now: plus(WED_10AM, 180) });
    assert.equal(summary.reasons["too late to send"], 1);
    const overview = await deskOverview(store, dental, plus(WED_10AM, 180));
    assert.equal(overview.feed.today.find((r) => r.id === leadId)?.alert, WHATSAPP_FAILED);
  });
});

describe("a booking sent twice", () => {
  afterEach(() => mock.restoreAll());

  it("returns the same reference within 30 minutes and sends nothing again", async () => {
    const number = phone();
    const first = await submitLead(booking(number), { now: WED_10AM });
    assert.equal(first.status, 201);
    const again = await submitLead(booking(number), { now: plus(WED_10AM, 1) });
    assert.equal(again.status, 200);
    assert.ok(first.body.ok && again.body.ok);
    if (!first.body.ok || !again.body.ok) return;
    assert.equal(again.body.lead.reference, first.body.lead.reference);
    assert.equal(again.body.lead.id, first.body.lead.id);
    assert.equal(again.body.message?.status, "sandbox", "the patient sees the same confirmation screen");
    assert.equal(again.body.message?.preview, first.body.message?.preview);

    const leads = await store.leads.listByPhone(dental.id, number.replace(/^0/, "+234"));
    assert.equal(leads.length, 1);
    const messages = await store.messages.list({ leadId: first.body.lead.id, limit: 50 });
    assert.equal(messages.filter((m) => m.kind === "confirmation").length, 1);
    assert.equal(messages.filter((m) => m.kind === "clinic_alert").length, 1);
  });

  it("treats a different time sent within 30 minutes as the same request", async () => {
    const number = phone();
    const first = await submitLead(booking(number), { now: WED_10AM });
    const again = await submitLead(booking(number, { preferredWindow: "afternoon" }), { now: plus(WED_10AM, 10) });
    assert.ok(first.body.ok && again.body.ok);
    if (first.body.ok && again.body.ok) assert.equal(again.body.lead.reference, first.body.lead.reference);
  });

  it("saves a new request after 30 minutes, at another clinic, or after a cancellation", async () => {
    const number = phone();
    const first = await submitLead(booking(number), { now: WED_10AM });
    assert.ok(first.body.ok);
    const later = await submitLead(booking(number), { now: new Date(WED_10AM.getTime() + DUPLICATE_WINDOW_MS + 60_000) });
    assert.equal(later.status, 201);

    const other = getClient("demo-medspa");
    const service = other.services[0];
    const elsewhere = await submitLead(booking(number, { clientId: other.id, treatmentId: service.id }), { now: plus(WED_10AM, 1) });
    assert.equal(elsewhere.status, 201);

    const number2 = phone();
    const cancelled = await submitLead(booking(number2), { now: WED_10AM });
    assert.ok(cancelled.body.ok);
    if (!cancelled.body.ok) return;
    assert.ok((await runDeskAction(store, dental, cancelled.body.lead.id, { action: "cancel" }, plus(WED_10AM, 1))).ok);
    assert.equal((await submitLead(booking(number2), { now: plus(WED_10AM, 2) })).status, 201);
  });

  it("answers a second request while WhatsApp is still failing with the same failed screen", async () => {
    process.env.WHATSAPP_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "123456789";
    try {
      const calls = whatsapp(notOnWhatsApp);
      const number = phone();
      await submitLead(booking(number), { now: WED_10AM });
      const again = await submitLead(booking(number), { now: plus(WED_10AM, 1) });
      assert.ok(again.body.ok);
      if (again.body.ok) assert.equal(again.body.message?.status, "failed");
      assert.equal(calls.length, 1, "WhatsApp is not asked twice");
    } finally {
      delete process.env.WHATSAPP_TOKEN;
      delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    }
  });
});

describe("two front-desk devices on the same booking", () => {
  type Tap = DeskAction;
  const TAPS: Record<string, Tap> = {
    confirm: { action: "confirm", ...TOMORROW_10AM },
    change: { action: "change", date: "2026-12-04", minutes: 660 },
    complete: { action: "complete" },
    no_show: { action: "no_show" },
    undo: { action: "undo" },
    cancel: { action: "cancel" },
  };

  /** Each starting state, and the taps the desk offers in it (src/lib/desk/view.ts). */
  const STATES: { name: string; taps: (keyof typeof TAPS)[]; make: () => Promise<Lead> }[] = [
    { name: "a new request", taps: ["confirm", "cancel"], make: () => newLead(store) },
    {
      name: "booked for today",
      taps: ["complete", "no_show", "change", "cancel"],
      make: () => newLead(store, { status: "booked", appointmentAt: at("2026-12-02", 9), confirmedAt: plus(WED_10AM, -60), statusChangedAt: plus(WED_10AM, -60) }),
    },
    {
      name: "booked for a later day",
      taps: ["change", "cancel"],
      make: () => newLead(store, { status: "booked", appointmentAt: at("2026-12-05", 10), confirmedAt: plus(WED_10AM, -60), statusChangedAt: plus(WED_10AM, -60) }),
    },
    {
      name: "just marked completed (Undo showing)",
      taps: ["undo"],
      make: async () => {
        const lead = await newLead(store, { status: "booked", appointmentAt: at("2026-12-02", 9), confirmedAt: plus(WED_10AM, -60) });
        assert.ok((await markVisitCompleted(store, dental, lead.id, plus(WED_10AM, -0.5))).ok);
        return (await store.leads.get(lead.id))!;
      },
    },
    {
      name: "marked as missed",
      taps: ["change", "cancel"],
      make: async () => {
        const lead = await newLead(store, { status: "booked", appointmentAt: at("2026-12-02", 9), confirmedAt: plus(WED_10AM, -120) });
        assert.ok((await markNoShow(store, dental, lead.id, plus(WED_10AM, -30))).ok);
        return (await store.leads.get(lead.id))!;
      },
    },
  ];

  for (const state of STATES) {
    for (const first of state.taps) {
      for (const second of state.taps) {
        it(`${state.name}: ${first} on one device, then ${second} on another`, async () => {
          const lead = await state.make();
          const seen = lead.statusChangedAt?.toISOString() ?? null;
          const one = await runDeskAction(store, dental, lead.id, { ...TAPS[first], seen }, WED_10AM);
          assert.ok(one.ok, `${first}: ${!one.ok && one.error}`);
          const afterFirst = (await store.leads.get(lead.id))!;
          const queuedBefore = (await store.scheduled.list({ leadId: lead.id })).map((r) => `${r.kind}:${r.status}`).sort();

          const two = await runDeskAction(store, dental, lead.id, { ...TAPS[second], seen }, plus(WED_10AM, 0.1));
          assert.equal(two.ok, false);
          if (!two.ok) {
            assert.equal(two.status, 409);
            assert.equal(two.conflict, true);
            assert.equal(two.error, ALREADY_DONE);
          }
          const afterSecond = (await store.leads.get(lead.id))!;
          assert.equal(afterSecond.status, afterFirst.status, "the second tap changed nothing");
          assert.equal(afterSecond.statusChangedAt?.getTime(), afterFirst.statusChangedAt?.getTime());
          assert.deepEqual((await store.scheduled.list({ leadId: lead.id })).map((r) => `${r.kind}:${r.status}`).sort(), queuedBefore, "nothing queued or cancelled twice");
        });
      }
    }
  }

  it("still says Too late to undo when the minute has passed, not another device", async () => {
    const lead = await newLead(store, { status: "booked", appointmentAt: at("2026-12-02", 9), confirmedAt: plus(WED_10AM, -60) });
    assert.ok((await markVisitCompleted(store, dental, lead.id, WED_10AM)).ok);
    const fresh = (await store.leads.get(lead.id))!;
    const late = await runDeskAction(store, dental, lead.id, { action: "undo", seen: fresh.statusChangedAt!.toISOString() }, new Date(WED_10AM.getTime() + UNDO_MS + 10_000));
    assert.equal(late.ok, false);
    if (!late.ok) {
      assert.match(late.error, /Too late to undo/);
      assert.notEqual(late.conflict, true);
    }
  });

  it("answers the screen with 409 and conflict: true, and the row carries its version", async () => {
    process.env.DESK_PIN = "front-desk-2468";
    resetAgencySandbox();
    try {
      const cookie = `${DESK_COOKIE}=${(await createSessionFor(DESK_SESSION, "front-desk-2468")).value}`;
      const lead = await newLead(store, { createdAt: new Date() });
      const overview = await deskOverview(store, dental, new Date());
      const row = overview.feed.today.find((r: DeskRow) => r.id === lead.id)!;
      assert.equal(row.version, null);
      const call = (body: unknown) =>
        actionRoute(
          new Request(`https://clinic.test/api/desk/bookings/${lead.id}`, {
            method: "POST",
            headers: { "content-type": "application/json", cookie, origin: "https://clinic.test", "sec-fetch-site": "same-origin" },
            body: JSON.stringify(body),
          }) as never,
          { params: Promise.resolve({ id: lead.id }) },
        );
      assert.equal((await call({ action: "confirm", date: "2099-01-05", minutes: 600, seen: row.version })).status, 200);
      const stale = await call({ action: "cancel", seen: row.version });
      assert.equal(stale.status, 409);
      assert.deepEqual(await stale.json(), { ok: false, error: ALREADY_DONE, conflict: true });
      assert.equal((await store.leads.get(lead.id))!.status, "booked");
    } finally {
      delete process.env.DESK_PIN;
    }
  });
});

describe("awkward days on the front desk", () => {
  it("works on a day the clinic is closed", async () => {
    const sunday = at("2026-12-06", 10);
    await newLead(store, { createdAt: plus(sunday, -30) });
    const overview = await deskOverview(store, dental, sunday);
    assert.equal(overview.today, "2026-12-06");
    assert.equal(overview.feed.today.length, 1, "open requests still show");
    assert.notEqual(overview.days[0].date, "2026-12-06", "today isn't offered as a day to book");
    assert.equal(overview.days[0].label, "Tomorrow");
    assert.equal(overview.metrics.confirmed.today, 0);
  });

  it("works before anything is booked", async () => {
    const overview = await deskOverview(store, dental, WED_10AM);
    assert.deepEqual(overview.feed, { today: [], upcoming: [], recent: [] });
    assert.equal(overview.metrics.bookings.value, 0);
    assert.equal(overview.metrics.bookings.previous, 0);
    assert.equal(overview.metrics.replySeconds, null);
    assert.deepEqual(overview.metrics.recalled, { value: 0, bookedAgain: 0 });
    assert.deepEqual(overview.metrics.reviews, { value: 0, opened: 0 });
  });

  it("starts the numbers again on the first of the month, in clinic time", async () => {
    // 11:50pm on 31 December in Abuja is still December, though it's a new day elsewhere.
    await newLead(store, { createdAt: at("2026-12-31", 23, 50) });
    await newLead(store, { createdAt: at("2027-01-01", 0, 10) });
    const metrics = await deskMetrics(store, dental, at("2027-01-01", 0, 30));
    assert.equal(metrics.monthLabel, "January");
    assert.equal(metrics.previousLabel, "December");
    assert.equal(metrics.bookings.value, 1);
    // The same 30 minutes of December: nothing then.
    assert.equal(metrics.bookings.previous, 0);
  });

  it("offers days across the turn of the month and year", () => {
    const days = openDays(dental, "2026-12-30", 4);
    assert.deepEqual(
      days.map((d) => d.date),
      ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"],
    );
    assert.equal(days[0].label, "Today");
    assert.equal(days[1].label, "Tomorrow");
  });
});

describe("when the manager email for 'Something wasn't right' fails", () => {
  it("shows on the desk row until someone acts on it", async () => {
    // The booking came in at 9:55; the patient tapped "Something wasn't right" at 9:58.
    const feedbackAt = plus(WED_10AM, -2);
    const lead = await newLead(store, {
      status: "completed",
      appointmentAt: at("2026-12-02", 9),
      completedAt: at("2026-12-02", 9, 45),
      statusChangedAt: at("2026-12-02", 9, 45),
      feedback: "problem",
      feedbackAt,
    });
    const email = {
      clientId: dental.id,
      leadId: lead.id,
      direction: "out" as const,
      channel: "email" as const,
      kind: "clinic_alert" as const,
      to: "manager@clinic.example",
      body: "Patient said something wasn't right",
      template: null,
      provider: "resend" as const,
      providerMessageId: null,
      error: "Resend returned HTTP 500",
      sentAt: null,
    };
    // A failed booking email from before the feedback doesn't count.
    await store.messages.create({ ...email, status: "failed", createdAt: plus(lead.createdAt, 1) });
    let overview = await deskOverview(store, dental, WED_10AM);
    let row = [...overview.feed.today, ...overview.feed.recent].find((r) => r.id === lead.id)!;
    assert.equal(row.alert, null);

    await store.messages.create({ ...email, status: "failed", createdAt: plus(feedbackAt, 0.1) });
    overview = await deskOverview(store, dental, WED_10AM);
    row = [...overview.feed.today, ...overview.feed.recent].find((r) => r.id === lead.id)!;
    assert.equal(row.alert, MANAGER_EMAIL_FAILED);
    assert.equal(row.note, "Said something wasn't right: manager to call");
  });

  it("never shows a warning on a cancelled booking", () => {
    const lead = { status: "cancelled" as LeadStatus, feedback: null, feedbackAt: null } as Lead;
    assert.equal(deliveryAlert(lead, [], [{ direction: "out", channel: "whatsapp", kind: "booked", status: "failed", createdAt: WED_10AM } as never]), null);
  });
});
