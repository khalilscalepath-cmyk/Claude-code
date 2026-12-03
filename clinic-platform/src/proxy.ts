import { NextResponse, type NextRequest } from "next/server";
import { isSignedIn, MIN_PIN_LENGTH, pinState } from "@/lib/agency/auth";
import { deskAccess, isDeskSignedIn } from "@/lib/desk/auth";

/**
 * Gate in front of the agency hub and the front-desk screen. Without AGENCY_PIN the hub
 * doesn't exist (404), so clinic sites built from this repo never expose it; without
 * DESK_PIN, /desk doesn't exist either (except on the demo site, where the agency PIN opens
 * it). Pages are static shells; their data comes from /api/agency/* and /api/desk/*, which
 * check the session again.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/desk" || pathname.startsWith("/desk/") || pathname.startsWith("/api/desk")) return deskGate(request);
  return agencyGate(request);
}

async function deskGate(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/desk");
  const access = deskAccess();
  if (access.status === "off") return new NextResponse("Not found", { status: 404, headers: noIndex() });
  if (access.status === "too_short") {
    return new NextResponse(`The front-desk screen is switched off: DESK_PIN must be at least ${MIN_PIN_LENGTH} characters.`, {
      status: 503,
      headers: { ...noIndex(), "content-type": "text/plain; charset=utf-8" },
    });
  }
  const signedIn = await isDeskSignedIn(request);
  const isLogin = pathname === "/desk/login" || pathname === "/api/desk/session";
  const next = pathname === "/desk" && !search ? null : `${pathname}${search}`;

  if (!signedIn && !isLogin) {
    if (isApi) return NextResponse.json({ ok: false, error: "Sign in again", signedOut: true }, { status: 401, headers: noIndex() });
    // Demo site without DESK_PIN: the agency PIN opens the desk.
    const login = new URL(access.status === "agency" ? "/agency/login" : "/desk/login", request.url);
    if (access.status === "agency") login.searchParams.set("next", next ?? "/desk");
    else if (next) login.searchParams.set("next", next);
    return NextResponse.redirect(login, { headers: noIndex() });
  }
  if (pathname === "/desk/login" && (signedIn || access.status === "agency")) {
    const target = signedIn ? "/desk" : "/agency/login?next=/desk";
    return NextResponse.redirect(new URL(target, request.url), { headers: noIndex() });
  }
  const response = NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

async function agencyGate(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/agency");
  const state = pinState();

  if (state.status === "off") return new NextResponse("Not found", { status: 404, headers: noIndex() });
  if (state.status === "too_short") {
    return new NextResponse(`The agency hub is switched off: AGENCY_PIN must be at least ${MIN_PIN_LENGTH} characters.`, {
      status: 503,
      headers: { ...noIndex(), "content-type": "text/plain; charset=utf-8" },
    });
  }

  const signedIn = await isSignedIn(request);
  const isLogin = pathname === "/agency/login" || pathname === "/api/agency/session";

  if (!signedIn && !isLogin) {
    if (isApi) return NextResponse.json({ ok: false, error: "Sign in again", signedOut: true }, { status: 401, headers: noIndex() });
    const login = new URL("/agency/login", request.url);
    if (pathname !== "/agency") login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login, { headers: noIndex() });
  }
  if (signedIn && pathname === "/agency/login") {
    return NextResponse.redirect(new URL("/agency", request.url), { headers: noIndex() });
  }
  const response = NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function noIndex() {
  return { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" };
}

export const config = {
  matcher: ["/agency", "/agency/:path*", "/api/agency/:path*", "/desk", "/desk/:path*", "/api/desk/:path*"],
};
