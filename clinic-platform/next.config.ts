import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  images: {
    // AVIF is ~20% smaller than WebP on phones; WebP is the fallback.
    formats: ["image/avif", "image/webp"],
    // 60 for the large photo at the top (smaller download, faster first screen), 75 elsewhere.
    qualities: [60, 75],
  },
  cacheComponents: true,
  // Don't announce the framework in every response.
  poweredByHeader: false,
  async headers() {
    const headers = securityHeaders({
      dev: process.env.NODE_ENV !== "production",
      // Vercel always serves HTTPS; a local `next start` on http://localhost must not upgrade.
      upgradeInsecure: process.env.VERCEL === "1",
    });
    return [{ source: "/:path*", headers }];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
