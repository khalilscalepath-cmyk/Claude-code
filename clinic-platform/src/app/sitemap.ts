import type { MetadataRoute } from "next";
import { getActiveClient } from "@/config/client.config";
import { siteUrl } from "@/lib/messaging/visit-templates";

/** The clinic's booking page. Empty on the demo site, whose pages are marked noindex. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (getActiveClient().mode === "demo") return [];
  return [{ url: `${siteUrl()}/`, changeFrequency: "monthly", priority: 1 }];
}
