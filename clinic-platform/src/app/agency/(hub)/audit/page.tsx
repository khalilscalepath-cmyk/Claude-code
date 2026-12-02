import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "../../_components/ui";
import { AuditView } from "./AuditView";

export const metadata: Metadata = { title: "Leak audit" };

export default function AuditPage() {
  return (
    <Suspense fallback={<Loading what="the audit" />}>
      <AuditView />
    </Suspense>
  );
}
