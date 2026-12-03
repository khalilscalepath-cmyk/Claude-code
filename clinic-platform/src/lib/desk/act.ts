/**
 * Runs one front-desk tap on a booking, safely when two phones or tablets are open at once.
 *
 * Each row on /desk carries the time its status last changed ("version"). The tap sends it
 * back; if the booking has changed since (another device, or the visit-completed link), nothing
 * happens and the screen says "Already done on another device" and refreshes.
 */
import type { ClientConfig } from "@/config/client.config";
import { cancelBooking, changeTime, confirmBooking, markNoShow, markVisitCompleted, undoOutcome, type ActionResult } from "@/lib/followup/actions";
import type { Store } from "@/lib/leads/types";

export const ALREADY_DONE = "Already done on another device. The list is up to date now.";

export type DeskAction =
  | { action: "confirm" | "change"; date: string; minutes: number }
  | { action: "complete" | "no_show" | "undo" | "cancel" };

export async function runDeskAction(
  store: Store,
  client: ClientConfig,
  leadId: string,
  input: DeskAction & { seen?: string | null },
  now: Date,
  options: { delayMs?: number } = {},
): Promise<ActionResult> {
  if (input.seen !== undefined) {
    const lead = await store.leads.get(leadId);
    if (lead && lead.clientId === client.id && (lead.statusChangedAt?.toISOString() ?? null) !== input.seen) {
      return { ok: false, status: 409, error: ALREADY_DONE, conflict: true };
    }
  }
  const result = await (() => {
    switch (input.action) {
      case "confirm":
        return confirmBooking(store, client, leadId, { date: input.date, minutes: input.minutes }, now);
      case "change":
        return changeTime(store, client, leadId, { date: input.date, minutes: input.minutes }, now);
      case "complete":
        return markVisitCompleted(store, client, leadId, now, options);
      case "no_show":
        return markNoShow(store, client, leadId, now, options);
      case "undo":
        return undoOutcome(store, client, leadId, now);
      case "cancel":
        return cancelBooking(store, client, leadId, now);
    }
  })();
  return !result.ok && result.conflict ? { ...result, error: ALREADY_DONE } : result;
}
