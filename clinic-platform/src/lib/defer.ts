import { after } from "next/server";
import { logFailure } from "@/lib/log";

/**
 * Run work after the response has been sent, so the patient's screen isn't kept waiting.
 * Outside a request (tests, scripts) `after` isn't available, so the work just runs.
 */
export function runAfter(work: Promise<unknown> | (() => Promise<unknown>)): void {
  const task = typeof work === "function" ? work : () => work;
  try {
    after(task);
  } catch {
    void task().catch((error: unknown) => logFailure("after", "background task", error));
  }
}
