import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";
import { maskPhone, normalizePhone } from "@/lib/phone";

describe("environment", () => {
  it("defaults to embedded PGlite and the dev adapter", () => {
    const env = parseEnv({});
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.MESSAGING_PROVIDER).toBe("dev");
    expect(env.SENDING_PAUSED).toBe(false);
  });

  it("treats empty strings as unset and parses flags", () => {
    const env = parseEnv({ DATABASE_URL: "", SENDING_PAUSED: "true", ENABLE_INTERNAL_ROUTES: "" });
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.SENDING_PAUSED).toBe(true);
    expect(env.ENABLE_INTERNAL_ROUTES).toBe(false);
  });

  it("requires a Postgres URL in production and never echoes values", () => {
    expect(() => parseEnv({ NODE_ENV: "production" })).toThrow(/DATABASE_URL: required/);
    try {
      parseEnv({ DATABASE_URL: "mysql://user:hunter2@db" });
    } catch (e) {
      expect(String(e)).toMatch(/DATABASE_URL/);
      expect(String(e)).not.toMatch(/hunter2/);
    }
  });

  it("rejects a short health token", () => {
    expect(() => parseEnv({ HEALTH_TOKEN: "short" })).toThrow(/HEALTH_TOKEN/);
  });
});

describe("phone numbers", () => {
  it("normalises national formats to E.164", () => {
    expect(normalizePhone("(312) 555-0142", "US")).toMatchObject({
      ok: true,
      e164: "+13125550142",
    });
    expect(normalizePhone("+61 491 570 156")).toMatchObject({ ok: true, e164: "+61491570156" });
  });

  it("rejects junk with a reason", () => {
    expect(normalizePhone("   ")).toEqual({ ok: false, reason: "empty" });
    expect(normalizePhone("call me", "US")).toEqual({ ok: false, reason: "unparseable" });
    expect(normalizePhone("+1 555 123", "US")).toMatchObject({ ok: false });
  });

  it("masks for lists", () => {
    expect(maskPhone("+13125550142")).toBe("•••• 0142");
  });
});
