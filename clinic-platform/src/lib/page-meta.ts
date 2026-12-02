import type { Metadata, Viewport } from "next";
import type { DemoLink } from "@/components/DemoBar";
import { getActiveClient, getDemoClients, type ClientConfig } from "@/config/client.config";

const CATEGORY_LABEL: Record<ClientConfig["category"], string> = {
  dental: "Dental clinic",
  medspa: "Med spa",
};

/** Links for the demo switcher. The active demo lives at "/", the others at /demo/<slug>. */
export function demoLinksFor(current: ClientConfig): DemoLink[] {
  const active = getActiveClient();
  return getDemoClients().map((c) => ({
    href: c.id === active.id ? "/" : `/demo/${c.slug}`,
    label: CATEGORY_LABEL[c.category],
    active: c.id === current.id,
  }));
}

export function clinicMetadata(client: ClientConfig): Metadata {
  const title = `${client.clinic.name}, ${client.clinic.area}: book online`;
  return {
    title,
    description: client.copy.metaDescription,
    // Demo pages must never appear in search results.
    robots: client.mode === "demo" ? { index: false, follow: false } : undefined,
    openGraph: { title, description: client.copy.metaDescription, type: "website" },
  };
}

export function clinicViewport(client: ClientConfig): Viewport {
  return { themeColor: client.theme.brand };
}
