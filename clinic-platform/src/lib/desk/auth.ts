/**
 * PIN sign-in for the front-desk screen (/desk). Separate from the agency hub: the clinic
 * sets DESK_PIN (8+ characters) and a phone or tablet stays signed in for 7 days. Changing
 * the PIN signs every device out.
 *
 * On the demo site (a demo CLIENT_ID), a signed-in agency session also opens /desk, so the
 * agency can show it on a sales call. When DESK_PIN isn't set there, /desk asks for the
 * agency PIN instead. On a live clinic's site, only DESK_PIN opens it.
 */
import { clientRegistry } from "@/config/clients";
import {
  isSignedIn as agencySignedIn,
  MIN_PIN_LENGTH,
  pinState as agencyPinState,
  readCookie,
  verifySessionFor,
  type SessionKind,
} from "@/lib/agency/auth";

export const DESK_COOKIE = "desk_session";
export const DESK_SESSION_DAYS = 7;

export const DESK_SESSION: SessionKind = {
  prefix: "desk-session",
  hours: DESK_SESSION_DAYS * 24,
  get secret() {
    return process.env.DESK_SESSION_SECRET;
  },
};

export type DeskPinState = { status: "off" } | { status: "too_short" } | { status: "on"; pin: string };

export function deskPinState(): DeskPinState {
  const pin = process.env.DESK_PIN?.trim();
  if (!pin) return { status: "off" };
  if (pin.length < MIN_PIN_LENGTH) return { status: "too_short" };
  return { status: "on", pin };
}

/** Is this deployment serving a demo clinic? Read straight from the registry (no validation) so the proxy stays light. */
export function isDemoSite(): boolean {
  const id = process.env.CLIENT_ID?.trim() || "demo-dental";
  return (clientRegistry[id] as { mode?: string } | undefined)?.mode === "demo";
}

/** Whether /desk exists here, and how people sign in to it. */
export type DeskAccess =
  | { status: "off" }
  | { status: "too_short" }
  /** DESK_PIN set: sign in at /desk/login (agency sessions also work on the demo site). */
  | { status: "pin"; pin: string; agencyToo: boolean }
  /** Demo site without DESK_PIN: sign in with the agency PIN. */
  | { status: "agency" };

export function deskAccess(): DeskAccess {
  const desk = deskPinState();
  const agencyOn = isDemoSite() && agencyPinState().status === "on";
  if (desk.status === "on") return { status: "pin", pin: desk.pin, agencyToo: agencyOn };
  if (desk.status === "too_short") return { status: "too_short" };
  return agencyOn ? { status: "agency" } : { status: "off" };
}

/** How this request is signed in to the desk: its own desk PIN cookie, the agency session (demo site only), or not at all. */
export async function deskSignIn(request: Request, now: Date = new Date()): Promise<"pin" | "agency" | null> {
  const access = deskAccess();
  if (access.status === "off" || access.status === "too_short") return null;
  if (access.status === "pin") {
    const ok = await verifySessionFor(DESK_SESSION, readCookie(request.headers.get("cookie"), DESK_COOKIE), access.pin, now);
    if (ok) return "pin";
    if (!access.agencyToo) return null;
  }
  return (await agencySignedIn(request, now)) ? "agency" : null;
}

export async function isDeskSignedIn(request: Request, now: Date = new Date()): Promise<boolean> {
  return (await deskSignIn(request, now)) !== null;
}

/** For /api/desk routes: null when signed in, otherwise the response to send. */
export async function requireDesk(request: Request): Promise<Response | null> {
  const access = deskAccess();
  if (access.status === "off") return new Response("Not found", { status: 404 });
  if (access.status === "too_short") return Response.json({ ok: false, error: "DESK_PIN is too short" }, { status: 503 });
  if (await isDeskSignedIn(request)) return null;
  return Response.json({ ok: false, error: "Sign in again", signedOut: true }, { status: 401 });
}
