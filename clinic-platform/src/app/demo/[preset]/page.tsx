import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { ClinicPage } from "@/components/ClinicPage";
import { getActiveClient, getDemoClients } from "@/config/client.config";
import { clinicMetadata, clinicViewport, demoLinksFor } from "@/lib/page-meta";

type Props = { params: Promise<{ preset: string }> };

function findDemo(slug: string) {
  return getDemoClients().find((c) => c.slug === slug);
}

/** /demo/dental and /demo/medspa are prerendered. For a live clinic these pages return 404. */
export function generateStaticParams() {
  const demos = getDemoClients();
  // At least one entry is required for a fully static build; for live clinics it renders a 404.
  return demos.length ? demos.map((c) => ({ preset: c.slug })) : [{ preset: getActiveClient().slug }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const demo = findDemo((await params).preset);
  return demo ? clinicMetadata(demo) : {};
}

export async function generateViewport({ params }: Props): Promise<Viewport> {
  const demo = findDemo((await params).preset);
  return demo ? clinicViewport(demo) : {};
}

export default async function DemoPage({ params }: Props) {
  const demo = findDemo((await params).preset);
  if (!demo) notFound();
  return <ClinicPage client={demo} demoLinks={demoLinksFor(demo)} />;
}
