import { isWithinWindow, nextWindowStart, type SendWindow, startOfLocalDay } from "@/lib/time";
import { type Channel, KIND_RULES, type MessageKind, RESPONSIVE_WINDOW_MINUTES } from "./kinds";

/**
 * The send policy, as a pure function. Every outbound message is evaluated here — first when
 * it is requested and again when a deferred message comes due — so a consent withdrawn or a
 * STOP received in between always wins.
 *
 * Order matters: hard blocks (paused, no address, opted out, no consent) before soft limits
 * (caps, quiet hours), so a blocked message is never "deferred" into a later send.
 */

export type BlockReason =
  | "sending_paused"
  | "no_address"
  | "opted_out"
  | "no_consent"
  | "contact_daily_cap";

export type DeferReason =
  | "quiet_hours"
  | "marketing_gap"
  | "clinic_daily_cap"
  | "contact_daily_cap";

export type Decision =
  | { action: "send"; immediateResponse: boolean }
  | { action: "defer"; reason: DeferReason; until: Date }
  | { action: "block"; reason: BlockReason };

export type ClinicPolicy = {
  paused: boolean;
  timezone: string;
  window: SendWindow;
  dailyMarketingCap: number;
  marketingGapHours: number;
  contactDailyCap: number;
};

export type PolicyInput = {
  now: Date;
  kind: MessageKind;
  channel: Channel;
  globalPaused: boolean;
  clinic: ClinicPolicy;
  recipient: { address: string | null; timezone: string | null };
  /** The address is on the clinic's opt-out list for this channel. */
  suppressed: boolean;
  /** Latest consent state for (channel, purpose of this kind). */
  consent: "granted" | "revoked" | "none";
  /** When the person did the thing this message answers (booked, called, asked). */
  respondsToInboundAt: Date | null;
  history: {
    /** Messages sent/sending to this contact since local midnight in the recipient's zone. */
    contactSentToday: number;
    lastMarketingSentAt: Date | null;
    /** Marketing messages sent/sending by the clinic since local midnight in the clinic's zone. */
    clinicMarketingSentToday: number;
  };
};

const HOUR = 60 * 60 * 1000;

export function evaluate(input: PolicyInput): Decision {
  const { now, clinic, recipient } = input;
  const rule = KIND_RULES[input.kind];
  const tz = recipient.timezone ?? clinic.timezone;

  if (input.globalPaused || clinic.paused) return block("sending_paused");
  if (!recipient.address) return block("no_address");
  if (input.suppressed) return block("opted_out");
  if (input.consent !== "granted") return block("no_consent");

  const immediateResponse =
    rule.responsive &&
    input.respondsToInboundAt !== null &&
    now.getTime() - input.respondsToInboundAt.getTime() >= 0 &&
    now.getTime() - input.respondsToInboundAt.getTime() <= RESPONSIVE_WINDOW_MINUTES * 60_000;

  // Safety net against loops (e.g. two auto-responders texting each other).
  if (input.history.contactSentToday >= clinic.contactDailyCap) {
    if (immediateResponse) return block("contact_daily_cap");
    const tomorrow = new Date(startOfLocalDay(now, tz).getTime() + 36 * HOUR);
    return defer(
      "contact_daily_cap",
      nextWindowStart(startOfLocalDay(tomorrow, tz), tz, clinic.window),
    );
  }

  if (rule.purpose === "marketing") {
    const last = input.history.lastMarketingSentAt;
    const gapEnds = last ? new Date(last.getTime() + clinic.marketingGapHours * HOUR) : null;
    if (gapEnds && gapEnds > now) {
      return defer("marketing_gap", nextWindowStart(gapEnds, tz, clinic.window));
    }
    if (input.history.clinicMarketingSentToday >= clinic.dailyMarketingCap) {
      const clinicTomorrow = startOfLocalDay(
        new Date(startOfLocalDay(now, clinic.timezone).getTime() + 36 * HOUR),
        clinic.timezone,
      );
      return defer("clinic_daily_cap", nextWindowStart(clinicTomorrow, tz, clinic.window));
    }
  }

  if (!immediateResponse && !isWithinWindow(now, tz, clinic.window)) {
    return defer("quiet_hours", nextWindowStart(now, tz, clinic.window));
  }

  return { action: "send", immediateResponse };
}

function block(reason: BlockReason): Decision {
  return { action: "block", reason };
}

function defer(reason: DeferReason, until: Date): Decision {
  return { action: "defer", reason, until };
}
