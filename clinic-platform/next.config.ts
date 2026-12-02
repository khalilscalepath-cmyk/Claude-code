import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // AVIF is ~20% smaller than WebP on phones; WebP is the fallback.
    formats: ["image/avif", "image/webp"],
    // 60 for the large photo at the top (smaller download, faster first screen), 75 elsewhere.
    qualities: [60, 75],
  },
  cacheComponents: true,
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
