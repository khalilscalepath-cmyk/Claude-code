import { NextResponse, type NextRequest } from "next/server";
import { isSignedIn, MIN_PIN_LENGTH, pinState } from "@/lib/agency/auth";

/**
 * Gate in front of the agency hub. Without AGENCY_PIN the hub doesn't exist (404), so clinic
 * sites built from this repo never expose it. Pages are static shells; their data comes from
 * /api/agency/*, which checks the session again.
 */
export async function proxy(request: NextRequest) {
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
  matcher: ["/agency", "/agency/:path*", "/api/agency/:path*"],
};
