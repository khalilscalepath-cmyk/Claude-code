/**
 * Why a WhatsApp send failed, and whether trying again could help (SOP 2).
 *
 * Try again: WhatsApp was busy or slow (timeouts, its own errors, rate limits). The message is
 * put back in the queue and tried up to 3 more times over about 30 minutes.
 * Stop: trying again gives the same answer (not on WhatsApp, template not approved, the
 * patient stopped messages, a setup problem). The front desk is told to call instead.
 *
 * Meta's codes: https://developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes
 */
import { WhatsAppError } from "./whatsapp";

/** Busy or temporarily unavailable on Meta's side: worth another try. */
const TRY_AGAIN_CODES = new Set([
  1, // unknown API error
  2, // service temporarily unavailable
  4, // app rate limit
  80007, // account rate limit
  130429, // throughput limit
  131000, // something went wrong
  131016, // service unavailable
  131048, // spam rate limit (wait, then try)
  131056, // too many messages to this number at once
  133004, // server temporarily unavailable
]);

/** Retries, each this many minutes after the last try: about 30 minutes in all. */
export const RETRY_MINUTES = [2, 8, 20] as const;
export const MAX_RETRIES = RETRY_MINUTES.length;

export interface SendFailure {
  retry: boolean;
  /** Plain words for the queue and the logs. Never names or numbers. */
  kind: "busy" | "timeout" | "network" | "rejected";
}

export function classifySendError(error: unknown): SendFailure {
  if (error instanceof WhatsAppError) {
    if (error.code !== undefined && TRY_AGAIN_CODES.has(error.code)) return { retry: true, kind: "busy" };
    if (error.code === undefined && error.httpStatus !== undefined && (error.httpStatus >= 500 || error.httpStatus === 429)) {
      return { retry: true, kind: "busy" };
    }
    return { retry: false, kind: "rejected" };
  }
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError" || name === "AbortError") return { retry: true, kind: "timeout" };
  // fetch() itself failed: DNS, a dropped connection, a reset.
  if (error instanceof TypeError) return { retry: true, kind: "network" };
  return { retry: false, kind: "rejected" };
}

/** When the next try is due, or null when there are no tries left. `retriesSoFar` starts at 0. */
export function nextRetryAt(retriesSoFar: number, now: Date): Date | null {
  const minutes = RETRY_MINUTES[retriesSoFar];
  return minutes === undefined ? null : new Date(now.getTime() + minutes * 60_000);
}
