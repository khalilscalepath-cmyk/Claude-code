import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { getClient } from "@/config/client.config";
import {
  addVisit,
  cancelBooking,
  changeTime,
  confirmBooking,
  markNoShow,
  markVisitCompleted,
  SEND_DELAY_MS,
  undoOutcome,
} from "@/lib/followup/actions";
import { dispatchDue } from "@/lib/followup/dispatch";
import { getStore } from "@/lib/leads/store";
import type { Lead, Store } from "@/lib/leads/types";
import { handleWhatsAppWebhook } from "@/lib/messaging/webhook";
import { intervalText, midSentence } from "@/lib/messaging/visit-templates";
import { submitLead } from "@/lib/leads/submit";
import { zonedTime } from "@/lib/zoned";

delete process.env.DATABASE_URL;
delete process.env.WHATSAPP_TOKEN;
delete process.env.RESEND_API_KEY;
delete process.env.CRON_SECRET;
delete process.env.VISIT_WEBHOOK_SECRET;
process.env.SITE_URL = "https://clinic.example";

const dental = getClient("demo-dental");
const LAGOS = "Africa/Lagos";
/** Clinic time in Lagos. */
const at = (date: string, hh: number, mm = 0) => zonedTime(date, hh * 60 + mm, LAGOS);
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);
const DAY = 86_400_000;

const WED_10AM = at("2026-12-02", 10);

let seq = 0;
async function newLead(store: Store, over: Partial<Lead> = {}): Promise<Lead> {
  seq++;
  return store.leads.create({
    reference: `BSD-F${String(seq).padStart(4, "0")}`,
    clientId: "demo-dental",
    locationId: null,
    createdAt: plus(WED_10AM, -3_600_000),
    source: "website",
    landingPath: null,
    utm: null,
    treatmentId: "scale-polish",
    treatmentName: "Check-up, scale and polish",
    preferredDate: "2026-12-03",
    preferredWindow: "morning",
    voucherCode: null,
    name: "Amaka Obi",
    phone: `+2348035${String(100000 + seq)}`,
    channel: "whatsapp",
    consent: true,
    consentAt: WED_10AM,
    ...over,
  });
}

async function sent(store: Store, leadId: string) {
  return (await store.messages.list({ leadId, limit: 100 })).filter((m) => m.direction === "out" && m.status === "sandbox");
}

/** Book a visit for today 9am and mark it completed at 11am. */
async function completedVisit(store: Store, over: Partial<Lead> = {}) {
  const lead = await newLead(store, { status: "booked", appointmentAt: at("2026-12-02", 9), confirmedAt: WED_10AM, ...over });
  const done = at("2026-12-02", 11);
  const result = await markVisitCompleted(store, dental, lead.id, done);
  assert.ok(result.ok);
  return { lead, done };
}

let store: Store;
beforeEach(async () => {
  store = await getStore();
});

describe("wording", () => {
  it("turns recall gaps into plain words", () => {
    assert.equal(intervalText(182), "6 months");
    assert.equal(intervalText(42), "6 weeks");
    assert.equal(intervalText(28), "4 weeks");
    assert.equal(intervalText(35), "5 weeks");
    assert.equal(intervalText(365), "a year");
    assert.equal(midSentence("Check-up, scale and polish"), "check-up, scale and polish");
  });
});

describe("Confirm and Change time", () => {
  it("sends the booked message straight away, with no reminder when the visit is tomorrow", async () => {
    const lead = await newLead(store);
    const result = await confirmBooking(store, dental, lead.id, { date: "2026-12-03", minutes: 570 }, WED_10AM);
    assert.ok(result.ok && result.sendNow);
    const summary = await dispatchDue(store, { now: WED_10AM, leadId: lead.id });
    assert.equal(summary.sent, 1);
    const [booked] = await sent(store, lead.id);
    assert.equal(booked.kind, "booked");
    assert.match(booked.body, /^You're booked for Check-up, scale and polish on Thu 3 Dec at 9:30am at Bright Smile Dental, 00 Aminu Kano Crescent/);
    const rows = await store.scheduled.list({ leadId: lead.id });
    assert.deepEqual(rows.map((r) => r.kind), ["booked"], "tomorrow's 9am reminder time has already passed");
  });

  it("queues the day-before reminder and sends it once, with its two buttons", async () => {
    const lead = await newLead(store);
    await confirmBooking(store, dental, lead.id, { date: "2026-12-04", minutes: 660 }, WED_10AM);
    await dispatchDue(store, { now: WED_10AM, leadId: lead.id });
    const thu = at("2026-12-03", 10, 15);
    assert.equal((await dispatchDue(store, { now: thu, leadId: lead.id })).sent, 1);
    assert.equal((await dispatchDue(store, { now: plus(thu, 60_000), leadId: lead.id })).sent, 0, "second run sends nothing");
    const reminder = (await sent(store, lead.id)).find((m) => m.kind === "reminder");
    assert.equal(reminder?.body, "Hi Amaka, a reminder that you're booked at Bright Smile Dental tomorrow at 11am for check-up, scale and polish. Tap a button below to let us know.");
  });

  it("Change time cancels the old reminder and sends the new time", async () => {
    const lead = await newLead(store);
    await confirmBooking(store, dental, lead.id, { date: "2026-12-04", minutes: 660 }, WED_10AM);
    await dispatchDue(store, { now: WED_10AM, leadId: lead.id });
    const moved = await changeTime(store, dental, lead.id, { date: "2026-12-07", minutes: 900 }, plus(WED_10AM, 600_000));
    assert.ok(moved.ok);
    await dispatchDue(store, { now: plus(WED_10AM, 600_000), leadId: lead.id });
    const bookedBodies = (await sent(store, lead.id)).filter((m) => m.kind === "booked").map((m) => m.body);
    assert.equal(bookedBodies.length, 2);
    assert.ok(bookedBodies.some((b) => b.includes("on Mon 7 Dec at 3pm")));
    const rows = await store.scheduled.list({ leadId: lead.id, kinds: ["reminder"] });
    assert.deepEqual(rows.map((r) => r.status).sort(), ["cancelled", "queued"]);
    assert.equal((await dispatchDue(store, { now: at("2026-12-03", 10), leadId: lead.id })).sent, 0, "no reminder for the old time");
  });

  it("refuses a time that has passed", async () => {
    const lead = await newLead(store);
    const result = await confirmBooking(store, dental, lead.id, { date: "2026-12-01", minutes: 600 }, WED_10AM);
    assert.ok(!result.ok && result.status === 400);
  });
});

describe("Visit completed", () => {
  it("waits for the Undo minute, then thanks every patient with the review button", async () => {
    const { lead, done } = await completedVisit(store);
    assert.equal((await dispatchDue(store, { now: plus(done, 30_000), leadId: lead.id })).sent, 0, "inside the Undo minute");
    assert.equal((await dispatchDue(store, { now: plus(done, SEND_DELAY_MS), leadId: lead.id })).sent, 1);
    const review = (await sent(store, lead.id)).find((m) => m.kind === "review");
    assert.ok(review);
    const updated = await store.leads.get(lead.id);
    assert.match(updated?.reviewCode ?? "", /^[a-z0-9]{10}$/);
    assert.equal(
      review.body,
      `Thank you for visiting Bright Smile Dental, Amaka. How was your visit? If you have a minute, a quick Google review helps other people in Abuja find us.\nhttps://clinic.example/r/${updated?.reviewCode}`,
    );
  });

  it("never gates the review link: patients who said nothing, great or wasn't right all got it", async () => {
    const outcomes = [];
    for (const feedback of [null, "great", "problem"] as const) {
      const { lead, done } = await completedVisit(store, { feedback });
      await dispatchDue(store, { now: plus(done, SEND_DELAY_MS), leadId: lead.id });
      outcomes.push((await sent(store, lead.id)).some((m) => m.kind === "review" && m.body.includes("/r/")));
    }
    assert.deepEqual(outcomes, [true, true, true]);
  });

  it("Undo within the minute sends nothing and puts the booking back", async () => {
    const { lead, done } = await completedVisit(store);
    const undone = await undoOutcome(store, dental, lead.id, plus(done, 20_000));
    assert.ok(undone.ok);
    assert.equal(undone.lead.status, "booked");
    assert.equal((await dispatchDue(store, { now: plus(done, 5 * DAY), leadId: lead.id })).sent, 0);
    // Tapped again for real: the thank-you is queued again.
    const again = await markVisitCompleted(store, dental, lead.id, plus(done, 30_000));
    assert.ok(again.ok);
    assert.equal((await dispatchDue(store, { now: plus(done, 30_000 + SEND_DELAY_MS), leadId: lead.id })).sent, 1);
  });

  it("Undo after the thank-you has gone is refused", async () => {
    const { lead, done } = await completedVisit(store);
    await dispatchDue(store, { now: plus(done, SEND_DELAY_MS), leadId: lead.id });
    const late = await undoOutcome(store, dental, lead.id, plus(done, SEND_DELAY_MS + 1000));
    assert.ok(!late.ok && late.status === 409);
  });

  it("queues recall only when the patient agreed to reminders", async () => {
    const yes = await completedVisit(store, { remindersConsent: true });
    const no = await completedVisit(store, { remindersConsent: false });
    const [recall] = await store.scheduled.list({ leadId: yes.lead.id, kinds: ["recall"] });
    assert.equal(recall.dueAt.toISOString(), at("2027-06-02", 9).toISOString(), "182 days later, 9am");
    assert.equal((await store.scheduled.list({ leadId: no.lead.id, kinds: ["recall"] })).length, 0);
  });
});

describe("after the thank-you: buttons", () => {
  const tap = (lead: Lead, id: string) =>
    handleWhatsAppWebhook(
      { entry: [{ changes: [{ value: { messages: [{ from: lead.phone.slice(1), id: `wamid.${id}.${lead.id}`, type: "button", button: { payload: `${id}:${lead.id}`, text: id } }] } }] }] },
      store,
    );

  it("It was great: one referral message with a personal link and the reward", async () => {
    const { lead, done } = await completedVisit(store);
    await dispatchDue(store, { now: plus(done, SEND_DELAY_MS), leadId: lead.id });
    await tap(lead, "FEEDBACK_GREAT");
    await tap(lead, "FEEDBACK_GREAT");
    const referrals = (await sent(store, lead.id)).filter((m) => m.kind === "referral");
    assert.equal(referrals.length, 1, "one referral per visit");
    const updated = await store.leads.get(lead.id);
    assert.equal(updated?.feedback, "great");
    assert.equal(
      referrals[0].body,
      `Thank you, Amaka. If a friend or family member needs a dentist, send them your link and you'll both get ₦5,000 off your next visit: https://clinic.example/?ref=${updated?.referralCode}`,
    );
  });

  it("a friend booking through the link is marked as referred", async () => {
    const { lead } = await completedVisit(store);
    await tap(lead, "FEEDBACK_GREAT");
    const code = (await store.leads.get(lead.id))?.referralCode;
    const now = new Date();
    const { upcomingDays } = await import("@/lib/schedule");
    const [day] = upcomingDays(dental.hours, dental.timeZone, now);
    const result = await submitLead(
      { clientId: "demo-dental", treatmentId: "whitening", preferredDate: day.date, preferredWindow: day.windows[0].id, name: "Chidi Eze", phone: "0803 777 0001", consent: true, ref: code, remindersConsent: true, startedAt: now.getTime() - 30_000 },
      { now },
    );
    assert.ok(result.body.ok);
    if (!result.body.ok) return;
    const friend = await store.leads.get(result.body.lead.id);
    assert.equal(friend?.referredByLeadId, lead.id);
    assert.equal(friend?.source, "referral");
    assert.equal(friend?.remindersConsent, true);
  });

  it("Something wasn't right: apology, manager email, no referral and no day-3 reminder", async () => {
    const { lead, done } = await completedVisit(store);
    await dispatchDue(store, { now: plus(done, SEND_DELAY_MS), leadId: lead.id });
    await tap(lead, "FEEDBACK_PROBLEM");
    const out = await sent(store, lead.id);
    assert.ok(out.some((m) => m.kind === "feedback" && m.body.startsWith("We're sorry to hear that, Amaka.")));
    const email = out.find((m) => m.kind === "clinic_alert");
    assert.match(email?.body ?? "", /^Please call: Amaka Obi said something wasn't right/);
    assert.ok(!out.some((m) => m.kind === "referral"));
    assert.equal((await dispatchDue(store, { now: at("2026-12-05", 10), leadId: lead.id })).sent, 0);
  });

  it("sends the day-3 review reminder once, and not after the link was opened", async () => {
    const a = await completedVisit(store);
    const b = await completedVisit(store);
    for (const v of [a, b]) await dispatchDue(store, { now: plus(v.done, SEND_DELAY_MS), leadId: v.lead.id });
    const { GET } = await import("@/app/r/[code]/route");
    const code = (await store.leads.get(b.lead.id))?.reviewCode ?? "";
    const preview = await GET(new Request(`https://clinic.example/r/${code}`, { headers: { "user-agent": "WhatsApp/2.24" } }), { params: Promise.resolve({ code }) });
    assert.equal((await store.leads.get(b.lead.id))?.reviewOpenedAt, null, "a link preview isn't the patient");
    const opened = await GET(new Request(`https://clinic.example/r/${code}`, { headers: { "user-agent": "Mozilla/5.0 (iPhone)" } }), { params: Promise.resolve({ code }) });
    assert.equal(preview.status, 302);
    assert.equal(opened.headers.get("location"), "https://clinic.example/r/demo", "demo clinics never open a real Google form");
    assert.ok((await store.leads.get(b.lead.id))?.reviewOpenedAt);

    const day3 = at("2026-12-05", 10);
    assert.equal((await dispatchDue(store, { now: plus(day3, -DAY), leadId: a.lead.id })).sent, 0, "not before day 3");
    assert.equal((await dispatchDue(store, { now: day3, leadId: a.lead.id })).sent, 1);
    assert.equal((await dispatchDue(store, { now: plus(day3, DAY), leadId: a.lead.id })).sent, 0, "never twice");
    assert.equal((await dispatchDue(store, { now: day3, leadId: b.lead.id })).sent, 0, "opened the link");
    const k2 = (await sent(store, a.lead.id)).find((m) => m.kind === "review_reminder");
    assert.match(k2?.body ?? "", /^Hi Amaka, if you didn't get a chance yet, here's the link to share how your visit to Bright Smile Dental went\. Thank you\./);
  });

  it("Stop reminders cancels recall for that number", async () => {
    const { lead } = await completedVisit(store, { remindersConsent: true });
    await tap(lead, "REMINDERS_STOP");
    assert.equal((await store.leads.get(lead.id))?.remindersConsent, false);
    const [recall] = await store.scheduled.list({ leadId: lead.id, kinds: ["recall"] });
    assert.equal(recall.status, "cancelled");
  });

  it("I'll be there is recorded for the front desk", async () => {
    const lead = await newLead(store, { status: "booked", appointmentAt: at("2026-12-03", 9, 30) });
    await tap(lead, "ATTEND_YES");
    assert.ok((await store.leads.get(lead.id))?.patientConfirmedAt);
    assert.ok((await sent(store, lead.id)).some((m) => m.body === "Thank you, Amaka. See you on Thu 3 Dec at 9:30am."));
  });
});

describe("recall rules", () => {
  const due = at("2027-06-02", 10);

  it("sends the recall in plain words when it's due", async () => {
    const { lead } = await completedVisit(store, { remindersConsent: true });
    assert.equal((await dispatchDue(store, { now: due, leadId: lead.id })).sent, 1, "review, K2 are stale; recall goes");
    const recall = (await sent(store, lead.id)).find((m) => m.kind === "recall");
    assert.equal(recall?.body, "Hi Amaka, it's been about 6 months since your last check-up, scale and polish at Bright Smile Dental. Would you like to book your next one? Tap below to pick a time that suits.");
  });

  it("skips patients who replied STOP or booked again since", async () => {
    const stopped = await completedVisit(store, { remindersConsent: true });
    await store.optOuts.add("demo-dental", stopped.lead.phone, "whatsapp_stop");
    const rebooked = await completedVisit(store, { remindersConsent: true });
    await newLead(store, { phone: rebooked.lead.phone, createdAt: at("2026-12-20", 9) });
    for (const v of [stopped, rebooked]) await dispatchDue(store, { now: due, leadId: v.lead.id });
    for (const v of [stopped, rebooked]) assert.ok(!(await sent(store, v.lead.id)).some((m) => m.kind === "recall"));
    const [row] = await store.scheduled.list({ leadId: rebooked.lead.id, kinds: ["recall"] });
    assert.equal(row.reason, "booked again since");
  });

  it("holds a recall a week when the patient had a reminder in the last 7 days", async () => {
    const { lead } = await completedVisit(store, { remindersConsent: true });
    await store.messages.create({
      clientId: "demo-dental", leadId: null, direction: "out", channel: "whatsapp", kind: "review_reminder", to: lead.phone,
      body: "x", template: null, provider: "sandbox", providerMessageId: null, status: "sandbox", error: null, createdAt: plus(due, -2 * DAY),
    });
    const summary = await dispatchDue(store, { now: due, leadId: lead.id });
    assert.equal(summary.reasons["weekly limit"], 1);
    const [row] = await store.scheduled.list({ leadId: lead.id, kinds: ["recall"] });
    assert.equal(row.status, "queued");
    assert.equal(row.dueAt.toISOString(), plus(due, 7 * DAY).toISOString());
  });
});

describe("the daily run", () => {
  it("holds messages during quiet hours (8pm–8am) and sends them in the morning", async () => {
    const lead = await newLead(store);
    await confirmBooking(store, dental, lead.id, { date: "2026-12-04", minutes: 600 }, at("2026-12-02", 21));
    const night = await dispatchDue(store, { now: at("2026-12-02", 21), leadId: lead.id });
    assert.equal(night.sent, 0);
    assert.equal(night.waiting, 1);
    assert.equal((await dispatchDue(store, { now: at("2026-12-03", 8, 5), leadId: lead.id })).sent, 1);
  });

  it("two runs at once never send the same message twice", async () => {
    const leads = await Promise.all([1, 2, 3].map(() => newLead(store)));
    for (const l of leads) await confirmBooking(store, dental, l.id, { date: "2026-12-09", minutes: 600 }, WED_10AM);
    const runs = await Promise.all([dispatchDue(store, { now: WED_10AM }), dispatchDue(store, { now: WED_10AM })]);
    for (const l of leads) assert.equal((await sent(store, l.id)).filter((m) => m.kind === "booked").length, 1);
    assert.ok(runs[0].sent + runs[1].sent >= 3);
  });

  it("needs CRON_SECRET (16+ characters) and the right bearer", async () => {
    const { GET } = await import("@/app/api/cron/reactivate/route");
    const call = (auth?: string) => GET(new Request("https://clinic.example/api/cron/reactivate", { headers: auth ? { authorization: auth } : {} }));
    assert.equal((await call("Bearer x")).status, 503, "no secret set: off");
    process.env.CRON_SECRET = "short";
    assert.equal((await call("Bearer short")).status, 503, "too short");
    process.env.CRON_SECRET = "a-long-enough-cron-secret";
    assert.equal((await call()).status, 401);
    assert.equal((await call("Bearer wrong-secret-of-some-length")).status, 401);
    const ok = await call("Bearer a-long-enough-cron-secret");
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.ok, true);
    assert.equal(typeof body.sent, "number");
    assert.doesNotMatch(JSON.stringify(body), /Amaka|\+234/, "counts only, no names or numbers");
    delete process.env.CRON_SECRET;
  });
});

describe("Didn't come, Cancel and Add a visit", () => {
  it("Didn't come offers the next two open days after the Undo minute", async () => {
    const lead = await newLead(store, { status: "booked", appointmentAt: at("2026-12-02", 9) });
    await markNoShow(store, dental, lead.id, WED_10AM);
    assert.equal((await dispatchDue(store, { now: plus(WED_10AM, 10_000), leadId: lead.id })).sent, 0);
    await dispatchDue(store, { now: plus(WED_10AM, SEND_DELAY_MS), leadId: lead.id });
    const g = (await sent(store, lead.id)).find((m) => m.kind === "no_show");
    assert.equal(g?.body, "Hi Amaka, we missed you at Bright Smile Dental on Wed 2 Dec. No problem, these things happen. Would tomorrow or Fri 4 Dec work instead? Reply here and we'll book it.");
  });

  it("Cancel stops everything queued", async () => {
    const lead = await newLead(store);
    await confirmBooking(store, dental, lead.id, { date: "2026-12-08", minutes: 600 }, WED_10AM);
    await dispatchDue(store, { now: WED_10AM, leadId: lead.id });
    const result = await cancelBooking(store, dental, lead.id, plus(WED_10AM, 1000));
    assert.ok(result.ok && result.lead.status === "cancelled");
    assert.equal((await dispatchDue(store, { now: at("2026-12-07", 10), leadId: lead.id })).sent, 0);
  });

  it("Add a visit messages only patients who agreed, and only for a later day", async () => {
    const base = { name: "Ngozi Ade", treatmentId: "fillings", remindersConsent: false };
    const noConsent = await addVisit(store, dental, { ...base, phone: "+2348039990001", slot: { date: "2026-12-04", minutes: 600 }, consent: false }, WED_10AM);
    const today = await addVisit(store, dental, { ...base, phone: "+2348039990002", slot: { date: "2026-12-02", minutes: 900 }, consent: true }, WED_10AM);
    const later = await addVisit(store, dental, { ...base, phone: "+2348039990003", slot: { date: "2026-12-04", minutes: 600 }, consent: true }, WED_10AM);
    assert.ok(noConsent.ok && today.ok && later.ok);
    assert.equal(noConsent.lead.consentSource, "desk");
    assert.equal(noConsent.lead.status, "booked");
    for (const r of [noConsent, today, later]) await dispatchDue(store, { now: WED_10AM, leadId: r.lead.id });
    assert.equal((await sent(store, noConsent.lead.id)).length, 0);
    assert.equal((await sent(store, today.lead.id)).length, 0);
    assert.deepEqual((await sent(store, later.lead.id)).map((m) => m.kind), ["booked"]);
    assert.equal((await store.scheduled.list({ leadId: noConsent.lead.id })).length, 0, "nothing queued without consent");
  });
});

describe("visit-completed link for clinic systems", () => {
  it("is off without a secret, checks it, and sends the thank-you straight away", async () => {
    const { POST } = await import("@/app/api/webhooks/visit-completed/route");
    const lead = await newLead(store, { status: "booked", appointmentAt: at("2026-12-02", 9) });
    const call = (auth: string, body: unknown) =>
      POST(new Request("https://clinic.example/api/webhooks/visit-completed", { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body) }));
    assert.equal((await call("Bearer x", { phone: lead.phone })).status, 404);
    process.env.VISIT_WEBHOOK_SECRET = "clinic-system-secret-123";
    assert.equal((await call("Bearer nope-nope-nope-nope", { phone: lead.phone })).status, 401);
    assert.equal((await call("Bearer clinic-system-secret-123", { phone: "+2348030000000" })).status, 404);
    const ok = await call("Bearer clinic-system-secret-123", { phone: lead.phone, reference: lead.reference });
    assert.equal(ok.status, 200);
    assert.equal((await store.leads.get(lead.id))?.status, "completed");
    delete process.env.VISIT_WEBHOOK_SECRET;
  });
});
