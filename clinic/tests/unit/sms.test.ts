import { describe, expect, it } from "vitest";
import { smsInfo } from "@/lib/sms";

describe("smsInfo", () => {
  it("fits 160 plain characters in one segment", () => {
    expect(smsInfo("a".repeat(160))).toMatchObject({ encoding: "GSM-7", segments: 1 });
    expect(smsInfo("a".repeat(161))).toMatchObject({ segments: 2 });
  });

  it("counts extended characters as two", () => {
    expect(smsInfo("€").characters).toBe(2);
  });

  it("flags characters that force UCS-2", () => {
    const info = smsInfo("You’re booked 🙂");
    expect(info.encoding).toBe("UCS-2");
    expect(info.nonGsm).toEqual(["’", "🙂"]);
    expect(info.segments).toBe(1);
  });
});
