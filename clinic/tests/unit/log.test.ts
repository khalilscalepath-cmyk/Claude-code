import { describe, expect, it } from "vitest";
import { REDACTED, redact, redactText } from "@/lib/log";

describe("log redaction", () => {
  it("replaces values under sensitive keys at any depth", () => {
    const out = redact({
      messageId: "6f1c2a7e-0b5d-4a8e-9c1d-426614174000",
      contact: { firstName: "Maya", phoneE164: "+13125550142", email: "m@example.com" },
      body: "Your cleaning is Thu at 9:30",
      list: [{ to: "+13125550142" }],
    }) as Record<string, unknown>;
    expect(out.messageId).toBe("6f1c2a7e-0b5d-4a8e-9c1d-426614174000");
    expect(out.contact).toEqual({ firstName: REDACTED, phoneE164: REDACTED, email: REDACTED });
    expect(out.body).toBe(REDACTED);
    expect(out.list).toEqual([{ to: REDACTED }]);
  });

  it("masks phone numbers and emails inside free text", () => {
    expect(redactText("Failed for +1 (312) 555-0142, contact maya@example.com")).toBe(
      "Failed for [phone], contact [email]",
    );
  });

  it("keeps IDs, dates and short numbers readable", () => {
    const text = "id 123e4567-e89b-12d3-a456-426614174000 on 2026-03-08 code 4021";
    expect(redactText(text)).toBe(text);
  });

  it("reduces errors to name and redacted message", () => {
    expect(redact(new Error("bad number +13125550142"))).toEqual({
      name: "Error",
      message: "bad number [phone]",
    });
  });
});
