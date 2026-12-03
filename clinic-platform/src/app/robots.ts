import type { MetadataRoute } from "next";
import { getActiveClient } from "@/config/client.config";
import { siteUrl } from "@/lib/messaging/visit-templates";

/** Private screens and API routes stay out of search. A demo site stays out of search entirely. */
export const PRIVATE_PATHS = ["/agency", "/desk", "/api", "/r/"];

export default function robots(): MetadataRoute.Robots {
  if (getActiveClient().mode === "demo") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
