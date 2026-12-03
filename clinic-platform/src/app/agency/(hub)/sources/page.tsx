import type { Metadata } from "next";
import { SourcesView } from "./SourcesView";

export const metadata: Metadata = { title: "Bookings by source" };

export default function SourcesPage() {
  return <SourcesView />;
}
