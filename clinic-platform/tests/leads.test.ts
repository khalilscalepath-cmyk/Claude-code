import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { POST } from "@/app/api/leads/route";
import { getClient } from "@/config/client.config";
import { getStore } from "@/lib/leads/store";
import { MAX_LEADS_PER_IP_PER_HOUR, submitLead } from "@/lib/leads/submit";
import { upcomingDays } from "@/lib/schedule";

delete process.env.DATABASE_URL; // tests always use the in-memory sandbox
delete process.env.WHATSAPP_TOKEN;
delete process.env.RESEND_API_KEY;

const WED_9AM = new Date("2026-12-02T08:00:00Z");

let phoneSeq = 10;
/** A fresh number each time, so one test's confirmation doesn't count against the next. */
const nextPhone = () => `0803 123 45${String(phoneSeq++).padStart(2, "0")}`;

function booking(overrides: Record<string, unknown> = {}) {
  return {
    clientId: "demo-dental",
    treatmentId: "scale-polish",
    preferredDate: "2026-12-03",
    preferredWindow: "morning",
    name: "Amaka Obi",
    phone: nextPhone(),
    consent: true,
    voucherCode: "SMILE10",
    startedAt: WED_9AM.getTime() - 30_000,
    ...overrides,
  };
}

async function sandboxLeads() {
  return (await getStore()).leads.list({ limit: 500 });
}

describe("POST /api/leads", () => {
  let before = 0;
  beforeEach(async () => {
    before = (await sandboxLeads()).length;
  });

  it("saves a valid booking request and returns a reference", async () => {
    const result = await submitLead(booking(), { now: WED_9AM });
    assert.equal(result.status, 201);
    assert.ok(result.body.ok);
    if (!result.body.ok) return;
    assert.equal(result.body.storage, "sandbox");
    assert.match(result.body.lead.reference, /^BSD-[A-HJ-KM-NP-Z2-9]{5}$/);

    const [saved] = await sandboxLeads();
    assert.equal(saved.reference, result.body.lead.reference);
    assert.match(saved.phone, /^\+23480312345\d\d$/);
    assert.equal(saved.treatmentName, "Check-up, scale and polish");
    assert.equal(saved.voucherCode, "SMILE10");
    assert.equal(saved.channel, "whatsapp");
    assert.equal(saved.consent, true);
    assert.equal(saved.status, "new");
    assert.equal(saved.responseSeconds, 0, "the sandbox confirmation counts as the first reply");
    assert.ok(saved.firstResponseAt);
  });

  it("returns the WhatsApp confirmation preview with its three quick replies", async () => {
    const result = await submitLead(booking({ name: "Amaka Obi" }), { now: WED_9AM });
    assert.ok(result.body.ok);
    if (!result.body.ok) return;
    const { message, lead } = result.body;
    assert.ok(message);
    assert.equal(message.status, "sandbox");
    assert.equal(message.channel, "whatsapp");
    assert.equal(message.seconds, 0);
    assert.deepEqual(message.buttons, ["Prices", "Location", "Change time"]);
    assert.match(message.preview, /^Hi Amaka, Bright Smile Dental has your booking request for Check-up, scale and polish on Thu 3 Dec, morning/);
    assert.ok(message.preview.includes(lead.reference));
    assert.match(message.preview, /Reply STOP to opt out\.$/);

    const store = await getStore();
    const sent = await store.messages.list({ leadId: lead.id });
    assert.deepEqual(sent.map((m) => m.kind).sort(), ["clinic_alert", "confirmation"]);
    const alert = sent.find((m) => m.kind === "clinic_alert");
    assert.equal(alert?.status, "sandbox");
    assert.match(alert?.body ?? "", /New booking request: Amaka Obi, Check-up, scale and polish/);
  });

  it("shows the preview every time in the sandbox, since nothing reaches a phone", async () => {
    const phone = nextPhone();
    for (const minutes of [0, 1, 2, 3]) {
      const now = new Date(WED_9AM.getTime() + minutes * 60_000);
      const r = await submitLead(booking({ phone, startedAt: now.getTime() - 30_000 }), { now });
      assert.ok(r.body.ok && r.body.message?.status === "sandbox");
    }
  });

  it("doesn't message a number that replied STOP", async () => {
    const phone = nextPhone();
    const store = await getStore();
    await store.optOuts.add("demo-dental", `+234${phone.replace(/\D/g, "").slice(1)}`, "whatsapp_stop");
    const r = await submitLead(booking({ phone }), { now: WED_9AM });
    assert.ok(r.body.ok && r.body.message?.status === "skipped" && r.body.message.reason === "opted out");
  });

  it(`limits one device to ${MAX_LEADS_PER_IP_PER_HOUR} requests an hour`, async () => {
    const ip = "203.0.113.7";
    for (let i = 0; i < MAX_LEADS_PER_IP_PER_HOUR; i++) {
      assert.equal((await submitLead(booking(), { now: WED_9AM, ip })).status, 201);
    }
    const blocked = await submitLead(booking(), { now: WED_9AM, ip });
    assert.equal(blocked.status, 429);
    assert.equal((await submitLead(booking(), { now: WED_9AM, ip: "203.0.113.8" })).status, 201, "other devices are fine");
    const store = await getStore();
    const [latest] = await store.leads.list({ limit: 1 });
    assert.notEqual(latest.ipHash, "203.0.113.8", "only a hash of the IP is stored");
    assert.match(latest.ipHash ?? "", /^[0-9a-f]{32}$/);
  });

  it("names each missing answer in plain words", async () => {
    const result = await submitLead({ consent: true }, { now: WED_9AM });
    assert.equal(result.status, 400);
    if (result.body.ok) return;
    assert.deepEqual(result.body.fieldErrors?.treatmentId, ["Choose a treatment"]);
    assert.deepEqual(result.body.fieldErrors?.preferredDate, ["Choose a day"]);
    assert.deepEqual(result.body.fieldErrors?.name, ["Enter your name"]);
    assert.deepEqual(result.body.fieldErrors?.phone, ["Enter your phone number"]);
  });

  it("accepts the med spa demo in demo mode", async () => {
    const result = await submitLead(
      booking({ clientId: "demo-medspa", treatmentId: "signature-facial", voucherCode: undefined }),
      { now: WED_9AM },
    );
    assert.equal(result.status, 201);
  });

  it("ignores a voucher code that doesn't match the clinic's voucher", async () => {
    await submitLead(booking({ voucherCode: "FAKE50" }), { now: WED_9AM });
    const [saved] = await sandboxLeads();
    assert.equal(saved.voucherCode, null);
  });

  it("requires consent to message the patient", async () => {
    const result = await submitLead(booking({ consent: false }), { now: WED_9AM });
    assert.equal(result.status, 400);
    assert.ok(!result.body.ok && result.body.fieldErrors?.consent);
  });

  it("rejects a phone number we can't message", async () => {
    const result = await submitLead(booking({ phone: "0603 123 4567" }), { now: WED_9AM });
    assert.equal(result.status, 400);
    assert.ok(!result.body.ok && result.body.fieldErrors?.phone);
  });

  it("rejects treatments the clinic doesn't offer", async () => {
    const result = await submitLead(booking({ treatmentId: "hair-transplant" }), { now: WED_9AM });
    assert.equal(result.status, 400);
    assert.ok(!result.body.ok && result.body.fieldErrors?.treatmentId);
  });

  it("rejects days the clinic is closed", async () => {
    const result = await submitLead(booking({ preferredDate: "2026-12-06" }), { now: WED_9AM });
    assert.equal(result.status, 400);
    assert.ok(!result.body.ok && result.body.fieldErrors?.preferredDate);
  });

  it("rejects clinics this deployment doesn't serve", async () => {
    const result = await submitLead(booking({ clientId: "someone-else" }), { now: WED_9AM });
    assert.equal(result.status, 400);
  });

  it("silently drops spam: honeypot filled or submitted in under 2 seconds", async () => {
    const honeypot = await submitLead(booking({ website: "http://spam.example" }), { now: WED_9AM });
    const tooFast = await submitLead(booking({ startedAt: WED_9AM.getTime() - 500 }), { now: WED_9AM });
    for (const r of [honeypot, tooFast]) {
      assert.equal(r.status, 200);
      assert.ok(r.body.ok && r.body.storage === "ignored");
    }
    assert.equal((await sandboxLeads()).length, before, "nothing saved");
  });

  it("works end to end over HTTP", async () => {
    const dental = getClient("demo-dental");
    const [firstDay] = upcomingDays(dental.hours, dental.timeZone);
    const request = new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        booking({
          preferredDate: firstDay.date,
          preferredWindow: firstDay.windows[0].id,
          startedAt: Date.now() - 30_000,
        }),
      ),
    });
    const response = await POST(request);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.match(body.lead.reference, /^BSD-/);
    assert.equal(body.message.status, "sandbox");
  });

  it("answers 400 to a body that isn't JSON", async () => {
    const response = await POST(new Request("http://localhost/api/leads", { method: "POST", body: "name=x" }));
    assert.equal(response.status, 400);
  });
});
