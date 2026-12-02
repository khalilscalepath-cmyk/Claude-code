import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { POST } from "@/app/api/leads/route";
import { getClient } from "@/config/client.config";
import { getLeadStore } from "@/lib/leads/store";
import { submitLead } from "@/lib/leads/submit";
import { upcomingDays } from "@/lib/schedule";

delete process.env.DATABASE_URL; // tests always use the in-memory sandbox

const WED_9AM = new Date("2026-12-02T08:00:00Z");

function booking(overrides: Record<string, unknown> = {}) {
  return {
    clientId: "demo-dental",
    treatmentId: "scale-polish",
    preferredDate: "2026-12-03",
    preferredWindow: "morning",
    name: "Amaka Obi",
    phone: "0803 123 4567",
    consent: true,
    voucherCode: "SMILE10",
    startedAt: WED_9AM.getTime() - 30_000,
    ...overrides,
  };
}

async function sandboxLeads() {
  return (await getLeadStore()).list({ limit: 500 });
}

describe("POST /api/leads", () => {
  let before = 0;
  beforeEach(async () => {
    before = (await sandboxLeads()).length;
  });

  it("saves a valid booking request and returns a reference", async () => {
    const result = await submitLead(booking(), WED_9AM);
    assert.equal(result.status, 201);
    assert.ok(result.body.ok);
    if (!result.body.ok) return;
    assert.equal(result.body.storage, "sandbox");
    assert.match(result.body.lead.reference, /^BSD-[A-HJ-KM-NP-Z2-9]{5}$/);

    const [saved] = await sandboxLeads();
    assert.equal(saved.reference, result.body.lead.reference);
    assert.equal(saved.phone, "+2348031234567");
    assert.equal(saved.treatmentName, "Check-up, scale and polish");
    assert.equal(saved.voucherCode, "SMILE10");
    assert.equal(saved.channel, "whatsapp");
    assert.equal(saved.consent, true);
    assert.equal(saved.status, "new");
    assert.equal(saved.responseSeconds, null);
  });

  it("accepts the med spa demo in demo mode", async () => {
    const result = await submitLead(
      booking({ clientId: "demo-medspa", treatmentId: "signature-facial", voucherCode: undefined }),
      WED_9AM,
    );
    assert.equal(result.status, 201);
  });

  it("ignores a voucher code that doesn't match the clinic's voucher", async () => {
    await submitLead(booking({ voucherCode: "FAKE50" }), WED_9AM);
    const [saved] = await sandboxLeads();
    assert.equal(saved.voucherCode, null);
  });

  it("requires consent to message the patient", async () => {
    const result = await submitLead(booking({ consent: false }), WED_9AM);
    assert.equal(result.status, 400);
    assert.ok(!result.body.ok && result.body.fieldErrors?.consent);
  });

  it("rejects a phone number we can't message", async () => {
    const result = await submitLead(booking({ phone: "0603 123 4567" }), WED_9AM);
    assert.equal(result.status, 400);
    assert.ok(!result.body.ok && result.body.fieldErrors?.phone);
  });

  it("rejects treatments the clinic doesn't offer", async () => {
    const result = await submitLead(booking({ treatmentId: "hair-transplant" }), WED_9AM);
    assert.equal(result.status, 400);
    assert.ok(!result.body.ok && result.body.fieldErrors?.treatmentId);
  });

  it("rejects days the clinic is closed", async () => {
    const result = await submitLead(booking({ preferredDate: "2026-12-06" }), WED_9AM);
    assert.equal(result.status, 400);
    assert.ok(!result.body.ok && result.body.fieldErrors?.preferredDate);
  });

  it("rejects clinics this deployment doesn't serve", async () => {
    const result = await submitLead(booking({ clientId: "someone-else" }), WED_9AM);
    assert.equal(result.status, 400);
  });

  it("silently drops spam: honeypot filled or submitted in under 2 seconds", async () => {
    const honeypot = await submitLead(booking({ website: "http://spam.example" }), WED_9AM);
    const tooFast = await submitLead(booking({ startedAt: WED_9AM.getTime() - 500 }), WED_9AM);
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
  });

  it("answers 400 to a body that isn't JSON", async () => {
    const response = await POST(new Request("http://localhost/api/leads", { method: "POST", body: "name=x" }));
    assert.equal(response.status, 400);
  });
});
