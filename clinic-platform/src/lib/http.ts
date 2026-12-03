/** Helpers shared by route handlers outside the agency hub. */
import { connection } from "next/server";

/** Always answer per request: never prerender a response at build time. */
export async function perRequest() {
  try {
    await connection();
  } catch (error) {
    // Outside a request (tests, scripts) there is nothing to prerender; anything else is real.
    if (!(error instanceof Error && error.message.includes("outside a request scope"))) throw error;
  }
}

const encoder = new TextEncoder();

/** Compare a secret without leaking where it differs (hashes first, so length doesn't leak). */
export async function secretMatches(given: string, expected: string): Promise<boolean> {
  const hash = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text)));
  const [a, b] = await Promise.all([hash(given), hash(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** "Authorization: Bearer <secret>" */
export function bearer(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

export const NO_STORE = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
