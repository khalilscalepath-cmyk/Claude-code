import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clientConfigSchema,
  getActiveClient,
  getBookableClientIds,
  getClient,
  getDemoClients,
} from "@/config/client.config";
import { clientRegistry } from "@/config/clients";
import { demoDental } from "@/config/clients/demo-dental";

describe("client config", () => {
  it("every registered clinic passes validation", () => {
    for (const id of Object.keys(clientRegistry)) {
      assert.doesNotThrow(() => getClient(id), `config "${id}" should be valid`);
    }
  });

  it("defaults to the dental demo when CLIENT_ID is not set", () => {
    assert.equal(getActiveClient().id, process.env.CLIENT_ID || "demo-dental");
  });

  it("demo presets are Abuja, NGN, WhatsApp-first and marked as demo", () => {
    const demos = getDemoClients();
    assert.deepEqual(demos.map((c) => c.slug).sort(), ["dental", "medspa"]);
    for (const c of demos) {
      assert.equal(c.mode, "demo");
      assert.equal(c.locale, "NG");
      assert.equal(c.currency, "NGN");
      assert.equal(c.primaryChannel, "whatsapp");
      assert.equal(c.timeZone, "Africa/Lagos");
      assert.match(c.clinic.area, /Abuja/);
    }
    assert.deepEqual(getBookableClientIds().sort(), ["demo-dental", "demo-medspa"]);
  });

  it("rejects an unknown CLIENT_ID with a readable message", () => {
    assert.throws(() => getClient("no-such-clinic"), /Unknown CLIENT_ID "no-such-clinic"/);
  });

  it("rejects a voucher that points at a missing service", () => {
    const bad = { ...demoDental, voucher: { ...demoDental.voucher, serviceId: "nope" } };
    const result = clientConfigSchema.safeParse(bad);
    assert.equal(result.success, false);
    assert.match(JSON.stringify(result.error?.issues), /not in services/);
  });

  it("rejects mismatched locale and currency", () => {
    const result = clientConfigSchema.safeParse({ ...demoDental, currency: "USD" });
    assert.equal(result.success, false);
  });

  it("rejects a bad colour and a bad phone number", () => {
    assert.equal(
      clientConfigSchema.safeParse({ ...demoDental, theme: { ...demoDental.theme, brand: "green" } }).success,
      false,
    );
    assert.equal(
      clientConfigSchema.safeParse({ ...demoDental, clinic: { ...demoDental.clinic, phone: "0803 123 4567" } })
        .success,
      false,
    );
  });

  it("rejects duplicate service ids", () => {
    const services = [...demoDental.services, demoDental.services[0]];
    assert.equal(clientConfigSchema.safeParse({ ...demoDental, services }).success, false);
  });

  it("accepts a US clinic on SMS", () => {
    const us = {
      ...demoDental,
      id: "us-test",
      locale: "US",
      currency: "USD",
      primaryChannel: "sms",
      timeZone: "America/New_York",
      clinic: { ...demoDental.clinic, phone: "+12025550147", whatsapp: "+12025550147" },
    };
    assert.equal(clientConfigSchema.safeParse(us).success, true);
  });
});
