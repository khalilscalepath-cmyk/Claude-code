/**
 * PIN sign-in for /agency. Works in the proxy and in route handlers (Web Crypto only).
 *
 * The session cookie holds an expiry time and an HMAC of it, keyed by the PIN (plus the
 * optional AGENCY_SESSION_SECRET). Changing the PIN therefore logs everyone out.
 *
 * The HMAC key is stretched from the PIN with PBKDF2 (600,000 rounds, the OWASP figure), so
 * someone holding a copied cookie can't test PIN guesses against it quickly. Each server works
 * the key out once per PIN and keeps it in memory, so only its first request pays (~0.2 s).
 */

export const SESSION_COOKIE = "agency_session";
export const SESSION_HOURS = 12;
export const MIN_PIN_LENGTH = 8;
export const MAX_FAILURES = 5;
export const LOCKOUT_MINUTES = 15;

export type PinState = { status: "off" } | { status: "too_short" } | { status: "on"; pin: string };

/** No AGENCY_PIN: the hub doesn't exist (404). Too short: switched off with a reason. */
export function pinState(): PinState {
  const pin = process.env.AGENCY_PIN?.trim();
  if (!pin) return { status: "off" };
  if (pin.length < MIN_PIN_LENGTH) return { status: "too_short" };
  return { status: "on", pin };
}

const encoder = new TextEncoder();

function toBase64Url(bytes: ArrayBuffer): string {
  let binary = "";
  for (const b of new Uint8Array(bytes)) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A PIN-protected area: the agency hub (12 hours) or the front desk (7 days per device). */
export interface SessionKind {
  /** Keeps agency and desk cookies apart even if someone uses the same PIN for both. */
  prefix: string;
  hours: number;
  secret?: string;
}

const AGENCY: SessionKind = { prefix: "agency-session", hours: SESSION_HOURS, get secret() { return process.env.AGENCY_SESSION_SECRET; } };

export const KDF_ROUNDS = 600_000;
const keyCache = new Map<string, Promise<CryptoKey>>();

async function sessionKey(kind: SessionKind, pin: string): Promise<CryptoKey> {
  const material = encoder.encode(`${kind.prefix}|${pin}|${kind.secret ?? ""}`);
  const id = toBase64Url(await crypto.subtle.digest("SHA-256", material));
  let key = keyCache.get(id);
  if (!key) {
    key = crypto.subtle
      .importKey("raw", material, "PBKDF2", false, ["deriveKey"])
      .then((base) =>
        crypto.subtle.deriveKey(
          { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(`clinic-session-v2|${kind.prefix}`), iterations: KDF_ROUNDS },
          base,
          { name: "HMAC", hash: "SHA-256", length: 256 },
          false,
          ["sign"],
        ),
      );
    // A handful of PINs at most (agency, desk, and a changed PIN); never grows without bound.
    if (keyCache.size >= 16) keyCache.clear();
    keyCache.set(id, key);
    key.catch(() => keyCache.delete(id));
  }
  return key;
}

async function signature(kind: SessionKind, pin: string, expires: number): Promise<string> {
  return toBase64Url(await crypto.subtle.sign("HMAC", await sessionKey(kind, pin), encoder.encode(`v2.${expires}`)));
}

/** Compare two strings without leaking where they differ. */
function sameText(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function createSessionFor(kind: SessionKind, pin: string, now: Date = new Date()): Promise<{ value: string; expires: Date }> {
  const expires = now.getTime() + kind.hours * 3_600_000;
  return { value: `${expires}.${await signature(kind, pin, expires)}`, expires: new Date(expires) };
}

export async function verifySessionFor(kind: SessionKind, value: string | undefined | null, pin: string, now: Date = new Date()): Promise<boolean> {
  if (!value) return false;
  const [expiresText, sig] = value.split(".");
  const expires = Number(expiresText);
  if (!Number.isFinite(expires) || !sig || expires <= now.getTime()) return false;
  if (expires > now.getTime() + kind.hours * 3_600_000 + 60_000) return false;
  return sameText(sig, await signature(kind, pin, expires));
}

export function createSession(pin: string, now: Date = new Date()) {
  return createSessionFor(AGENCY, pin, now);
}

export function verifySession(value: string | undefined | null, pin: string, now: Date = new Date()) {
  return verifySessionFor(AGENCY, value, pin, now);
}

/** Constant-time PIN check (compares hashes, so length doesn't leak either). */
export async function pinMatches(input: string, pin: string): Promise<boolean> {
  const hash = async (text: string) => toBase64Url(await crypto.subtle.digest("SHA-256", encoder.encode(text)));
  return sameText(await hash(input.trim()), await hash(pin));
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

/** Is this request signed in? */
export async function isSignedIn(request: Request, now: Date = new Date()): Promise<boolean> {
  const state = pinState();
  if (state.status !== "on") return false;
  return verifySession(readCookie(request.headers.get("cookie"), SESSION_COOKIE), state.pin, now);
}

/** For API routes: null when signed in, otherwise the response to send. */
export async function requireAgency(request: Request): Promise<Response | null> {
  const state = pinState();
  if (state.status === "off") return new Response("Not found", { status: 404 });
  if (state.status === "too_short") return Response.json({ ok: false, error: "AGENCY_PIN is too short" }, { status: 503 });
  if (await isSignedIn(request)) return null;
  return Response.json({ ok: false, error: "Sign in again", signedOut: true }, { status: 401 });
}
