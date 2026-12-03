/** Small helpers shared by the /api/agency route handlers. */
import { connection } from "next/server";
import { z } from "zod";
import { requireAgency } from "./auth";
import { DEFAULT_ASSUMPTIONS } from "./defaults";
import type { AgencySettings, AgencyStore } from "./types";
import { logFailure } from "@/lib/log";
import { crossSiteRefusal, readJsonBody } from "@/lib/api-guard";

const NO_STORE = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };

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

export function invalid(error: z.ZodError): Response {
  return fail("Check the highlighted fields", 400, { fieldErrors: z.flattenError(error).fieldErrors });
}

/** Always answer per request: never prerender a hub response at build time. */
async function perRequest() {
  try {
    await connection();
  } catch (error) {
    // Outside a request (tests, scripts) there is nothing to prerender; anything else is real.
    if (!(error instanceof Error && error.message.includes("outside a request scope"))) throw error;
  }
}

/**
 * Run a handler only for a signed-in agency session. Storage errors become a plain 500
 * (logged without any clinic or patient details).
 */
export async function guarded(request: Request, handler: () => Promise<Response>): Promise<Response> {
  await perRequest();
  const denied = await requireAgency(request);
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
    const code = logFailure("agency", "request", error);
    return fail(`Something went wrong saving that. Try again. Error code ${code}.`, 500, { code });
  }
}

export async function currentSettings(store: AgencyStore): Promise<AgencySettings> {
  return (await store.settings.get()) ?? { assumptions: structuredClone(DEFAULT_ASSUMPTIONS) };
}

export function serializeProspect<T extends { createdAt: Date; updatedAt: Date }>(p: T) {
  return { ...p, createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString() };
}
