/**
 * Checks every write request goes through before any work is done.
 *
 * - JSON only, at most 16 KB. Requiring `Content-Type: application/json` also stops a plain HTML
 *   form on another site posting here: browsers can only send JSON cross-site after asking
 *   permission, which this site never gives.
 * - Same site only, for anything that changes data from a browser. The sign-in cookies are
 *   already SameSite=Strict; this checks the browser's own Origin and Sec-Fetch-Site headers on
 *   top. Servers calling with a secret (webhooks, the daily run) don't send them and aren't
 *   affected.
 */
export const MAX_JSON_BYTES = 16 * 1024;

export type BodyResult = { ok: true; body: unknown } | { ok: false; status: 400 | 413; error: string };

const JSON_TYPE = /^application\/([\w.+-]+\+)?json\s*(;|$)/i;
const TOO_LARGE = "That's more than this form can send at once";

export async function readJsonBody(request: Request, notJson = "Send JSON", maxBytes = MAX_JSON_BYTES): Promise<BodyResult> {
  if (!JSON_TYPE.test((request.headers.get("content-type") ?? "").trim())) return { ok: false, status: 400, error: notJson };
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413, error: TOO_LARGE };

  // Read at most maxBytes, even when no length was declared (chunked uploads).
  let text = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: TOO_LARGE };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  }
  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: notJson };
  }
}

/** True when a browser says this request came from another site. */
export function isCrossSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  try {
    return new URL(origin).host !== host;
  } catch {
    // "null" (a sandboxed frame or a file) or garbage.
    return true;
  }
}

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/** A ready 403 for a cross-site write, or null when the request may go ahead. */
export function crossSiteRefusal(request: Request, headers: Record<string, string> = {}): Response | null {
  if (SAFE.has(request.method) || !isCrossSite(request)) return null;
  return Response.json({ ok: false, error: "This has to be sent from the clinic's own page" }, { status: 403, headers });
}
