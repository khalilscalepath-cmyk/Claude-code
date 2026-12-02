import type { Metadata } from "next";
import { DemoView } from "./DemoView";

export const metadata: Metadata = { title: "Live demo" };

export default function DemoPage() {
  return <DemoView />;
}
