/** Helpers shared by the /api/desk route handlers. */
import { getBookableClientIds, getClient, type ClientConfig } from "@/config/client.config";
import { dispatchDue } from "@/lib/followup/dispatch";
import type { ActionResult } from "@/lib/followup/actions";
import type { Store } from "@/lib/leads/types";
import { runAfter } from "@/lib/defer";
import { NO_STORE, perRequest } from "@/lib/http";
import { requireDesk } from "./auth";
import { logFailure } from "@/lib/log";
import { crossSiteRefusal, readJsonBody } from "@/lib/api-guard";

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

export function fail(error: string, status: number, extra: Record<string, unknown> = {}): Response {
  return json({ ok: false, error, ...extra }, status);
}

/** The request body as JSON: JSON content type only, at most 16 KB (src/lib/api-guard.ts). */
export async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const read = await readJsonBody(request);
  return read.ok ? read : { ok: false, response: fail(read.error, read.status) };
}

/**
 * Run a handler only for a signed-in front desk. Storage errors become a plain 500, logged
 * without any patient details.
 */
export async function deskGuarded(request: Request, handler: () => Promise<Response>): Promise<Response> {
  await perRequest();
  const denied = await requireDesk(request);
  if (denied) {
    const headers = new Headers(denied.headers);
    for (const [k, v] of Object.entries(NO_STORE)) headers.set(k, v);
    return new Response(denied.body, { status: denied.status, headers });
  }
  const refused = crossSiteRefusal(request, NO_STORE);
  if (refused) return refused;
  try {
    return await handler();
  } catch (error) {
    const code = logFailure("desk", "request", error);
    return fail(`Something went wrong saving that. Try again. Error code ${code}.`, 500, { code });
  }
}

/**
 * Which clinic the screen is for. A live clinic's site has exactly one; the demo site lets
 * the agency switch between its demo clinics with ?clientId=.
 */
export function deskClient(requested: string | null | undefined): ClientConfig | null {
  const ids = getBookableClientIds();
  const id = requested && ids.includes(requested) ? requested : ids[0];
  if (!id) return null;
  try {
    return getClient(id);
  } catch {
    return null;
  }
}

/** Send what a desk action queued: straight away, or after the Undo minute has passed. */
export function sendQueued(store: Store, leadId: string, result: Extract<ActionResult, { ok: true }>): void {
  if (result.sendNow) runAfter(() => dispatchDue(store, { leadId, now: new Date() }));
  if (result.sendAfterMs) {
    const wait = result.sendAfterMs;
    runAfter(async () => {
      await new Promise((resolve) => setTimeout(resolve, wait));
      await dispatchDue(store, { leadId, now: new Date() });
    });
  }
}
