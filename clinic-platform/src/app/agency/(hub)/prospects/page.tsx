import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "../../_components/ui";
import { ProspectsView } from "./ProspectsView";

export const metadata: Metadata = { title: "Clinics" };

export default function ProspectsPage() {
  return (
    <Suspense fallback={<Loading what="clinics" />}>
      <ProspectsView />
    </Suspense>
  );
}
