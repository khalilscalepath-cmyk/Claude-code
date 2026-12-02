import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { getClient } from "@/config/client.config";
import { createMemoryStore } from "@/lib/leads/memory-store";
import type { Lead, Store } from "@/lib/leads/types";
import { sendClinicAlert, sendConfirmation } from "@/lib/messaging/send";
import {
  CONFIRMATION_TEMPLATE_BODY,
  confirmationText,
  locationAnswer,
  pricesAnswer,
  quickReplyAnswer,
} from "@/lib/messaging/templates";

delete process.env.DATABASE_URL;
const dental = getClient("demo-dental");
const ARRIVED = new Date("2026-12-02T08:00:00Z");
let seq = 0;

async function newLead(store: Store, overrides: Partial<Lead> = {}): Promise<Lead> {
  return store.leads.create({
    reference: `BSD-T${String(seq++).padStart(4, "0")}`,
    clientId: dental.id,
    locationId: null,
    createdAt: ARRIVED,
    source: "website",
    landingPath: "/",
    utm: null,
    treatmentId: "scale-polish",
    treatmentName: "Check-up, scale and polish",
    preferredDate: "2026-12-03",
    preferredWindow: "morning",
    voucherCode: null,
    name: "Amaka Obi",
    phone: `+23480312${String(10000 + seq).slice(-5)}`,
    channel: "whatsapp",
    consent: true,
    consentAt: ARRIVED,
    ...overrides,
  });
}

type Call = { url: string; init: RequestInit };
function mockFetch(respond: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const call = { url: String(url), init };
    calls.push(call);
    return respond(call);
  });
  return calls;
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("message copy", () => {
  it("fills the approved template word for word", () => {
    const text = confirmationText(dental, {
      name: "Amaka Obi",
      treatmentName: "Check-up, scale and polish",
      preferredDate: "2026-12-03",
      preferredWindow: "morning",
      reference: "BSD-7K2QM",
    } as Lead);
    assert.equal(
      text,
      "Hi Amaka, Bright Smile Dental has your booking request for Check-up, scale and polish on Thu 3 Dec, morning (8am–12pm). We'll message you here to confirm the exact time. Your reference is BSD-7K2QM. Reply STOP to opt out.",
    );
    assert.equal(CONFIRMATION_TEMPLATE_BODY.match(/\{\{\d\}\}/g)?.length, 5);
  });

  it("answers the three buttons from the clinic's own details", () => {
    assert.match(pricesAnswer(dental), /Check-up, scale and polish: /);
    assert.match(locationAnswer(dental), new RegExp(dental.clinic.address.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(locationAnswer(dental), /Sun: closed/);
    assert.match(quickReplyAnswer("FAQ_CHANGE", dental, { reference: "BSD-7K2QM" } as Lead) ?? "", /BSD-7K2QM/);
    assert.equal(quickReplyAnswer("SOMETHING_ELSE", dental, null), null);
  });
});

describe("instant confirmation over WhatsApp", () => {
  let store: Store;
  beforeEach(() => {
    delete (globalThis as { __sandbox?: unknown }).__sandbox; // fresh sandbox per test
    store = createMemoryStore();
    process.env.WHATSAPP_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "123456789";
  });
  afterEach(() => {
    mock.restoreAll();
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  });

  it("sends the approved template with three quick-reply buttons and logs the reply time", async () => {
    const calls = mockFetch(() => json({ messages: [{ id: "wamid.SENT1" }] }));
    const lead = await newLead(store);
    const sentAt = new Date(ARRIVED.getTime() + 2_400);
    const result = await sendConfirmation(dental, lead, store, { now: () => sentAt });

    assert.equal(result.status, "sent");
    assert.equal(result.seconds, 2.4);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://graph.facebook.com/v27.0/123456789/messages");
    assert.equal((calls[0].init.headers as Record<string, string>).authorization, "Bearer test-token");
    const body = JSON.parse(String(calls[0].init.body));
    assert.equal(body.messaging_product, "whatsapp");
    assert.equal(body.to, lead.phone.slice(1));
    assert.equal(body.type, "template");
    assert.equal(body.template.name, "booking_request_received");
    assert.deepEqual(body.template.language, { code: "en" });
    const [bodyComponent, ...buttons] = body.template.components;
    assert.deepEqual(
      bodyComponent.parameters.map((p: { text: string }) => p.text),
      ["Amaka", "Bright Smile Dental", "Check-up, scale and polish", "Thu 3 Dec, morning (8am–12pm)", lead.reference],
    );
    assert.deepEqual(
      buttons.map((b: { index: number; parameters: { payload: string }[] }) => [b.index, b.parameters[0].payload]),
      [
        [0, "FAQ_PRICES"],
        [1, "FAQ_LOCATION"],
        [2, "FAQ_CHANGE"],
      ],
    );

    const [message] = await store.messages.list({ leadId: lead.id });
    assert.equal(message.status, "sent");
    assert.equal(message.providerMessageId, "wamid.SENT1");
    assert.equal(message.provider, "whatsapp");
    const [saved] = await store.leads.list();
    assert.equal(saved.responseSeconds, 2.4);
  });

  it("records a failure so the front desk replies by hand", async () => {
    mockFetch(() => json({ error: { message: "Template name does not exist in the translation", code: 132001 } }, 400));
    const lead = await newLead(store);
    const result = await sendConfirmation(dental, lead, store, { now: () => ARRIVED });
    assert.equal(result.status, "failed");
    assert.match(result.reason ?? "", /Template name does not exist/);
    const [message] = await store.messages.list({ leadId: lead.id });
    assert.equal(message.status, "failed");
    const [saved] = await store.leads.list();
    assert.equal(saved.responseSeconds, null, "a failed send is not a reply");
  });

  it("answers the screen after the timeout and finishes the send in the background", async () => {
    mockFetch(async () => {
      await new Promise((r) => setTimeout(r, 80));
      return json({ messages: [{ id: "wamid.SLOW" }] });
    });
    const lead = await newLead(store);
    let deferred: Promise<unknown> | null = null;
    const result = await sendConfirmation(dental, lead, store, { timeoutMs: 10, defer: (p) => (deferred = p) });
    assert.equal(result.status, "sending");
    assert.ok(deferred, "the send was handed to the background");
    assert.equal((await store.messages.list({ leadId: lead.id }))[0].status, "sending");
    await deferred;
    const [message] = await store.messages.list({ leadId: lead.id });
    assert.equal(message.status, "sent");
    assert.equal(message.providerMessageId, "wamid.SLOW");
  });

  it("sends at most one confirmation per number every 10 minutes and three a day", async () => {
    const calls = mockFetch(() => json({ messages: [{ id: `wamid.${calls.length}` }] }));
    const phone = "+2348039990000";
    const at = (minutes: number) => new Date(ARRIVED.getTime() + minutes * 60_000);
    const send = async (minutes: number) =>
      sendConfirmation(dental, await newLead(store, { phone, createdAt: at(minutes) }), store, { now: () => at(minutes) });

    assert.equal((await send(0)).status, "sent");
    const again = await send(5);
    assert.equal(again.status, "skipped");
    assert.equal(again.reason, "already confirmed in the last 10 minutes");
    assert.equal((await send(11)).status, "sent");
    assert.equal((await send(22)).status, "sent");
    const fourth = await send(33);
    assert.equal(fourth.status, "skipped");
    assert.equal(fourth.reason, "daily limit for this number reached");
    assert.equal(calls.length, 3, "only three messages reached WhatsApp");
    assert.equal((await send(24 * 60 + 1)).status, "sent", "a day later it's allowed again");
  });

  it("never messages a number that opted out", async () => {
    const calls = mockFetch(() => json({ messages: [{ id: "wamid.X" }] }));
    const lead = await newLead(store);
    await store.optOuts.add(dental.id, lead.phone, "whatsapp_stop");
    const result = await sendConfirmation(dental, lead, store, { now: () => ARRIVED });
    assert.equal(result.status, "skipped");
    assert.equal(result.reason, "opted out");
    assert.equal(calls.length, 0);
  });

  it("uses the sandbox for an SMS clinic until an SMS provider is added", async () => {
    const calls = mockFetch(() => json({}));
    const smsClinic = { ...dental, primaryChannel: "sms" as const };
    const lead = await newLead(store, { channel: "sms" });
    const result = await sendConfirmation(smsClinic, lead, store, { now: () => ARRIVED });
    assert.equal(result.status, "sandbox");
    assert.equal(calls.length, 0);
  });
});

describe("front desk alert", () => {
  let store: Store;
  beforeEach(() => {
    delete (globalThis as { __sandbox?: unknown }).__sandbox; // fresh sandbox per test
    store = createMemoryStore();
  });
  afterEach(() => {
    mock.restoreAll();
    delete process.env.RESEND_API_KEY;
    delete process.env.CLINIC_ALERT_EMAIL;
  });

  it("emails the front desk through Resend when a key and address are set", async () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.CLINIC_ALERT_EMAIL = "frontdesk@example.com";
    const calls = mockFetch(() => json({ id: "email_1" }));
    const lead = await newLead(store);
    await sendClinicAlert(dental, lead, { status: "failed", channel: "whatsapp", seconds: null, preview: "", buttons: [], reason: "timeout" }, store);

    assert.equal(calls[0].url, "https://api.resend.com/emails");
    const body = JSON.parse(String(calls[0].init.body));
    assert.deepEqual(body.to, ["frontdesk@example.com"]);
    assert.equal(body.from, "Clinic bookings <onboarding@resend.dev>");
    assert.match(body.subject, /^New booking request: Amaka Obi, Check-up, scale and polish/);
    assert.match(body.text, /didn't go out \(timeout\)\. Reply by hand now/);
    assert.match(body.text, /https:\/\/wa\.me\/234/);
    const [message] = await store.messages.list({ leadId: lead.id });
    assert.equal(message.provider, "resend");
    assert.equal(message.status, "sent");
  });

  it("records the alert in the sandbox without keys", async () => {
    const calls = mockFetch(() => json({}));
    const lead = await newLead(store);
    await sendClinicAlert(dental, lead, { status: "sandbox", channel: "whatsapp", seconds: 0, preview: "", buttons: [], reason: null }, store);
    assert.equal(calls.length, 0);
    const [message] = await store.messages.list({ leadId: lead.id });
    assert.equal(message.status, "sandbox");
    assert.match(message.body, /Sandbox mode: no WhatsApp message was sent/);
  });
});
