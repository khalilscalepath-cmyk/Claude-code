/**
 * Security headers sent with every response (wired up in next.config.ts).
 *
 * The content security policy is fixed rather than per-request: per-request codes (nonces)
 * would force every page to render on each visit instead of being served pre-built, which
 * is slower on phones. So inline scripts are allowed (Next.js needs a few small ones), but
 * nothing loads from another site: no outside scripts, images, fonts or connections, no
 * framing by other sites, and forms only post back here.
 *
 * HSTS (HTTPS only) is left to Vercel, which already sends it on every domain it serves.
 *
 * Built files under /_next/static/ (scripts, styles, fonts) only get `nosniff`: a page policy
 * does nothing on a script, and the full set would add about 700 bytes to each of the 25 or so
 * files a phone downloads. Pages, API answers, images and /public files get everything.
 */
export interface HeaderOptions {
  /** `next dev` needs eval and a websocket for fast refresh. Never true in production. */
  dev: boolean;
  /** Ask browsers to load any stray http:// link over https. Only where the site is served over HTTPS. */
  upgradeInsecure: boolean;
}

export function contentSecurityPolicy({ dev, upgradeInsecure }: HeaderOptions): string {
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:"]],
    ["font-src", ["'self'", "data:"]],
    ["connect-src", ["'self'", ...(dev ? ["ws:", "wss:"] : [])]],
    ["media-src", ["'self'"]],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["frame-src", ["'none'"]],
    ["frame-ancestors", ["'none'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
  ];
  const policy = directives.map(([name, values]) => `${name} ${values.join(" ")}`);
  if (upgradeInsecure) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

export function securityHeaders(options: HeaderOptions): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
  ];
}

/** The `headers()` rules for next.config.ts. Later rules add to earlier ones. */
export function headerRoutes(options: HeaderOptions): { source: string; headers: { key: string; value: string }[] }[] {
  return [
    { source: "/_next/static/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] },
    { source: "/:path((?!_next/static/).*)", headers: securityHeaders(options) },
  ];
}
