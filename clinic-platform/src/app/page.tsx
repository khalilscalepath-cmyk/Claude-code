import { ClinicPage } from "@/components/ClinicPage";
import { clientConfig } from "@/config/client.config";
import { clinicMetadata, clinicViewport, demoLinksFor } from "@/lib/page-meta";

export const metadata = clinicMetadata(clientConfig);
export const viewport = clinicViewport(clientConfig);

export default function Home() {
  return <ClinicPage client={clientConfig} demoLinks={demoLinksFor(clientConfig)} />;
}
