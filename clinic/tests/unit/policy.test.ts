import { describe, expect, it } from "vitest";
import { MESSAGE_KINDS } from "@/modules/messaging/kinds";
import { type Decision, evaluate, type PolicyInput } from "@/modules/messaging/policy";

const CHICAGO = "America/Chicago";
/** 2026-03-10 is a Tuesday after the US DST switch; Chicago = UTC-5. */
const chicago = (h: number, m = 0, day = 10) => new Date(Date.UTC(2026, 2, day, h + 5, m));

function input(overrides: Partial<PolicyInput> = {}): PolicyInput {
  return {
    now: chicago(11),
    kind: "appointment_reminder",
    channel: "sms",
    globalPaused: false,
    clinic: {
      paused: false,
      timezone: CHICAGO,
      window: { startMinute: 9 * 60, endMinute: 20 * 60 },
      dailyMarketingCap: 100,
      marketingGapHours: 72,
      contactDailyCap: 4,
    },
    recipient: { address: "+13125550142", timezone: null },
    suppressed: false,
    consent: "granted",
    respondsToInboundAt: null,
    history: { contactSentToday: 0, lastMarketingSentAt: null, clinicMarketingSentToday: 0 },
    ...overrides,
  };
}

const expectBlock = (d: Decision, reason: string) => expect(d).toEqual({ action: "block", reason });
const expectDefer = (d: Decision, reason: string, until: Date) =>
  expect(d).toEqual({ action: "defer", reason, until });

describe("send policy — hard blocks come first", () => {
  it("sends a reminder during sending hours", () => {
    expect(evaluate(input())).toEqual({ action: "send", immediateResponse: false });
  });

  it("blocks everything when the global kill switch is on", () => {
    expectBlock(evaluate(input({ globalPaused: true })), "sending_paused");
  });

  it("blocks everything when the clinic is paused", () => {
    expectBlock(evaluate(input({ clinic: { ...input().clinic, paused: true } })), "sending_paused");
  });

  it("blocks when there is no address", () => {
    expectBlock(evaluate(input({ recipient: { address: null, timezone: null } })), "no_address");
  });

  it("blocks opted-out addresses, even for a direct reply", () => {
    const d = evaluate(
      input({
        kind: "booking_confirmation",
        suppressed: true,
        respondsToInboundAt: chicago(10, 59),
      }),
    );
    expectBlock(d, "opted_out");
  });

  it.each(["none", "revoked"] as const)("blocks without consent (%s)", (consent) => {
    expectBlock(evaluate(input({ consent })), "no_consent");
  });

  it("a blocked message is never deferred instead (no consent at night stays blocked)", () => {
    expectBlock(evaluate(input({ consent: "none", now: chicago(23) })), "no_consent");
  });
});

describe("send policy — sending hours in the recipient's zone", () => {
  it("holds a non-urgent message sent at 21:40 until 9:00 next morning", () => {
    expectDefer(evaluate(input({ now: chicago(21, 40) })), "quiet_hours", chicago(9, 0, 11));
  });

  it("holds a message sent at 6:30 until 9:00 the same morning", () => {
    expectDefer(evaluate(input({ now: chicago(6, 30) })), "quiet_hours", chicago(9, 0));
  });

  it("treats the window end as exclusive (20:00 is outside)", () => {
    expect(evaluate(input({ now: chicago(20, 0) })).action).toBe("defer");
    expect(evaluate(input({ now: chicago(19, 59) })).action).toBe("send");
  });

  it("uses the recipient's own zone, not the clinic's", () => {
    // 10:30 in Chicago is 8:30 in Los Angeles → wait for 9:00 LA (= 11:00 Chicago).
    const d = evaluate(
      input({
        now: chicago(10, 30),
        recipient: { address: "+13105550161", timezone: "America/Los_Angeles" },
      }),
    );
    expectDefer(d, "quiet_hours", chicago(11, 0));
  });

  it("lets a direct reply out immediately at night, within 15 minutes of their action", () => {
    const d = evaluate(
      input({
        kind: "booking_confirmation",
        now: chicago(22, 10),
        respondsToInboundAt: chicago(22, 0),
      }),
    );
    expect(d).toEqual({ action: "send", immediateResponse: true });
  });

  it("does not treat a stale action (over 15 minutes) as a direct reply", () => {
    const d = evaluate(
      input({
        kind: "missed_call_reply",
        now: chicago(22, 30),
        respondsToInboundAt: chicago(22, 0),
      }),
    );
    expectDefer(d, "quiet_hours", chicago(9, 0, 11));
  });

  it("never lets a non-responsive kind skip sending hours, even with an inbound time", () => {
    const d = evaluate(
      input({ kind: "reactivation", now: chicago(22, 1), respondsToInboundAt: chicago(22, 0) }),
    );
    expect(d.action).toBe("defer");
  });

  it("ignores an inbound time in the future (clock skew is not a licence to send)", () => {
    const d = evaluate(
      input({ kind: "inquiry_reply", now: chicago(22, 0), respondsToInboundAt: chicago(22, 5) }),
    );
    expect(d.action).toBe("defer");
  });
});

describe("send policy — caps", () => {
  it("holds marketing inside the per-person gap, then respects sending hours", () => {
    // Last marketing at 19:00 on the 9th + 72h = 19:00 on the 12th (inside the window).
    const d = evaluate(
      input({
        kind: "reactivation",
        history: {
          contactSentToday: 0,
          lastMarketingSentAt: chicago(19, 0, 9),
          clinicMarketingSentToday: 0,
        },
      }),
    );
    expectDefer(d, "marketing_gap", chicago(19, 0, 12));
  });

  it("rolls a gap that ends at night over to the next morning", () => {
    const d = evaluate(
      input({
        kind: "reactivation",
        history: {
          contactSentToday: 0,
          lastMarketingSentAt: chicago(19, 45, 9),
          clinicMarketingSentToday: 0,
        },
        clinic: { ...input().clinic, marketingGapHours: 72 + 1 },
      }),
    );
    // 19:45 + 73h = 20:45 on the 12th → outside window → 9:00 on the 13th.
    expectDefer(d, "marketing_gap", chicago(9, 0, 13));
  });

  it("does not apply the marketing gap to service messages", () => {
    const d = evaluate(
      input({
        kind: "appointment_reminder",
        history: {
          contactSentToday: 0,
          lastMarketingSentAt: chicago(10, 0),
          clinicMarketingSentToday: 0,
        },
      }),
    );
    expect(d.action).toBe("send");
  });

  it("holds marketing once the clinic's daily cap is reached, until tomorrow's window", () => {
    const d = evaluate(
      input({
        kind: "reactivation",
        history: { contactSentToday: 0, lastMarketingSentAt: null, clinicMarketingSentToday: 100 },
      }),
    );
    expectDefer(d, "clinic_daily_cap", chicago(9, 0, 11));
  });

  it("holds a non-urgent message once the person's daily cap is reached", () => {
    const d = evaluate(
      input({
        history: { contactSentToday: 4, lastMarketingSentAt: null, clinicMarketingSentToday: 0 },
      }),
    );
    expectDefer(d, "contact_daily_cap", chicago(9, 0, 11));
  });

  it("blocks (not defers) a direct reply over the daily cap — likely an auto-reply loop", () => {
    const d = evaluate(
      input({
        kind: "inquiry_reply",
        respondsToInboundAt: chicago(10, 59),
        history: { contactSentToday: 4, lastMarketingSentAt: null, clinicMarketingSentToday: 0 },
      }),
    );
    expectBlock(d, "contact_daily_cap");
  });
});

describe("send policy — daylight saving", () => {
  it("holds a message on the spring-forward night until 9:00 local (14:00 UTC)", () => {
    // 2026-03-07 22:00 CST (UTC-6) → next 9:00 is 2026-03-08 09:00 CDT = 14:00 UTC.
    const d = evaluate(input({ now: new Date(Date.UTC(2026, 2, 8, 4, 0)) }));
    expectDefer(d, "quiet_hours", new Date(Date.UTC(2026, 2, 8, 14, 0)));
  });

  it("holds a message on the fall-back night until 9:00 local (15:00 UTC)", () => {
    // 2026-10-31 22:00 CDT (UTC-5) → next 9:00 is 2026-11-01 09:00 CST = 15:00 UTC.
    const d = evaluate(input({ now: new Date(Date.UTC(2026, 10, 1, 3, 0)) }));
    expectDefer(d, "quiet_hours", new Date(Date.UTC(2026, 10, 1, 15, 0)));
  });
});

describe("send policy — every kind is covered", () => {
  it.each(MESSAGE_KINDS)("%s is evaluated without throwing", (kind) => {
    expect(() => evaluate(input({ kind }))).not.toThrow();
  });
});
