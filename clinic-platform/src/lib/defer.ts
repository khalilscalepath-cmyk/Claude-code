import { after } from "next/server";

/**
 * Run work after the response has been sent, so the patient's screen isn't kept waiting.
 * Outside a request (tests, scripts) `after` isn't available, so the work just runs.
 */
export function runAfter(work: Promise<unknown> | (() => Promise<unknown>)): void {
  const task = typeof work === "function" ? work : () => work;
  try {
    after(task);
  } catch {
    void task().catch((error: unknown) => console.error("[after]", error instanceof Error ? error.message : error));
  }
}
