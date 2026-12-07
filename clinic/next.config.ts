import type { NextConfig } from "next";

/**
 * Baseline security headers for every route.
 * - No framing anywhere yet. The embeddable booking widget (Phase 4) will get its own
 *   route with an explicit frame-ancestors allowlist per clinic.
 * - Referrer stays on our origin, so signed patient links never leak to third parties.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Keep dev screenshots clean; errors still surface in the overlay.
  devIndicators: false,
  // PGlite ships WASM + data files that must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // /kit reads the token file at request time to show live contrast ratios.
  outputFileTracingIncludes: { "/kit": ["./src/ui/tokens.css"] },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
