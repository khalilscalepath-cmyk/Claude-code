import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "../../../_components/ui";
import { ReportView } from "./ReportView";

export const metadata: Metadata = { title: "Client report" };

export default function ReportPage() {
  return (
    <Suspense fallback={<Loading what="the report" />}>
      <ReportView />
    </Suspense>
  );
}
