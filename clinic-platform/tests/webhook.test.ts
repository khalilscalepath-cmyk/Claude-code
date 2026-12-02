import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { GET, POST } from "@/app/api/webhooks/whatsapp/route";
import { createMemoryStore } from "@/lib/leads/memory-store";
import type { Store } from "@/lib/leads/types";
import { verifySignature } from "@/lib/messaging/whatsapp";
import { handleWhatsAppWebhook } from "@/lib/messaging/webhook";

delete process.env.DATABASE_URL;
const PATIENT = "+2348031234567";

const inbound = (message: Record<string, unknown>) => ({
  object: "whatsapp_business_account",
  entry: [{ changes: [{ field: "messages", value: { messages: [{ from: PATIENT.slice(1), id: `wamid.IN${Math.random()}`, ...message }] } }] }],
});
const receipt = (id: string, status: string, timestamp: number) => ({
  entry: [{ changes: [{ value: { statuses: [{ id, status, timestamp: String(timestamp), recipient_id: PATIENT.slice(1) }] } }] }],
});

async function seedLead(store: Store) {
  return store.leads.create({
    reference: "BSD-7K2QM",
    clientId: "demo-dental",
    locationId: null,
    createdAt: new Date("2026-12-02T08:00:00Z"),
    source: "website",
    landingPath: "/",
    utm: null,
    treatmentId: "scale-polish",
    treatmentName: "Check-up, scale and polish",
    preferredDate: "2026-12-03",
    preferredWindow: "morning",
    voucherCode: null,
    name: "Amaka Obi",
    phone: PATIENT,
    channel: "whatsapp",
    consent: true,
    consentAt: new Date("2026-12-02T08:00:00Z"),
  });
}

describe("WhatsApp webhook: verification and signatures", () => {
  afterEach(() => {
    delete process.env.WHATSAPP_VERIFY_TOKEN;
    delete process.env.WHATSAPP_APP_SECRET;
    delete process.env.WHATSAPP_TOKEN;
  });

  it("echoes the challenge only for the right verify token", async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = "let-me-in";
    const ok = GET(new Request("http://x/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=let-me-in&hub.challenge=4242"));
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), "4242");
    const bad = GET(new Request("http://x/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=4242"));
    assert.equal(bad.status, 403);
  });

  it("refuses unsigned or wrongly signed events once the app secret is set", async () => {
    process.env.WHATSAPP_APP_SECRET = "shh";
    const body = JSON.stringify({ entry: [] });
    const sign = (secret: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
    const post = (signature?: string) =>
      POST(new Request("http://x/api/webhooks/whatsapp", { method: "POST", body, headers: signature ? { "x-hub-signature-256": signature } : {} }));
    assert.equal((await post()).status, 401);
    assert.equal((await post(sign("not-the-secret"))).status, 401);
    assert.equal((await post(sign("shh"))).status, 200);
    assert.equal(verifySignature(body, sign("shh"), "shh"), true);
  });

  it("won't run with live keys but no app secret", async () => {
    process.env.WHATSAPP_TOKEN = "live";
    const response = await POST(new Request("http://x/api/webhooks/whatsapp", { method: "POST", body: "{}" }));
    assert.equal(response.status, 500);
  });
});

describe("WhatsApp webhook: what happens next", () => {
  let store: Store;
  beforeEach(() => {
    delete (globalThis as { __sandbox?: unknown }).__sandbox; // fresh sandbox per test
    store = createMemoryStore();
  });
  afterEach(() => {
    mock.restoreAll();
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  });

  it("moves delivery receipts forward only", async () => {
    const lead = await seedLead(store);
    const message = await store.messages.create({
      clientId: "demo-dental", leadId: lead.id, direction: "out", channel: "whatsapp", kind: "confirmation",
      to: PATIENT, body: "Hi Amaka", template: "booking_request_received", provider: "whatsapp",
      providerMessageId: "wamid.OUT1", status: "sent", error: null, sentAt: new Date(),
    });
    await handleWhatsAppWebhook(receipt("wamid.OUT1", "read", 1_796_000_100), store);
    await handleWhatsAppWebhook(receipt("wamid.OUT1", "delivered", 1_796_000_050), store); // arrives late
    const [after] = await store.messages.list({ leadId: lead.id });
    assert.equal(after.id, message.id);
    assert.equal(after.status, "read");
    assert.ok(after.readAt);
  });

  it("answers the Prices button from the clinic's price list", async () => {
    const lead = await seedLead(store);
    const summary = await handleWhatsAppWebhook(inbound({ type: "button", button: { payload: "FAQ_PRICES", text: "Prices" } }), store);
    assert.deepEqual(summary, { receipts: 0, inbound: 1, replies: 1, optOuts: 0 });
    const messages = await store.messages.list({ leadId: lead.id });
    const reply = messages.find((m) => m.kind === "faq");
    assert.ok(reply);
    assert.equal(reply.status, "sandbox");
    assert.match(reply.body, /^Prices at Bright Smile Dental:/);
    assert.ok(messages.some((m) => m.direction === "in" && m.body === "Prices"));
  });

  it("sends the button answer through WhatsApp when keys are set", async () => {
    process.env.WHATSAPP_TOKEN = "t";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1";
    const bodies: { type: string; text: { body: string } }[] = [];
    mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ messages: [{ id: "wamid.FAQ" }] }), { status: 200 });
    });
    const lead = await seedLead(store);
    await handleWhatsAppWebhook(inbound({ type: "interactive", interactive: { type: "button_reply", button_reply: { id: "FAQ_CHANGE", title: "Change time" } } }), store);
    assert.equal(bodies.length, 1);
    assert.equal(bodies[0].type, "text");
    assert.match(bodies[0].text.body, /reference BSD-7K2QM/);
    const reply = (await store.messages.list({ leadId: lead.id })).find((m) => m.kind === "faq");
    assert.equal(reply?.status, "sent");
    assert.equal(reply?.providerMessageId, "wamid.FAQ");
  });

  it("STOP opts the number out and nothing more is sent", async () => {
    await seedLead(store);
    const stop = await handleWhatsAppWebhook(inbound({ type: "text", text: { body: " stop " } }), store);
    assert.equal(stop.optOuts, 1);
    assert.equal(await store.optOuts.has("demo-dental", PATIENT), true);
    const later = await handleWhatsAppWebhook(inbound({ type: "button", button: { payload: "FAQ_PRICES", text: "Prices" } }), store);
    assert.equal(later.replies, 0, "no answers after STOP");
  });

  it("leaves typed questions for the front desk", async () => {
    await seedLead(store);
    const summary = await handleWhatsAppWebhook(inbound({ type: "text", text: { body: "Do you take HMO?" } }), store);
    assert.deepEqual(summary, { receipts: 0, inbound: 1, replies: 0, optOuts: 0 });
  });
});
