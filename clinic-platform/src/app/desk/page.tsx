import type { Metadata } from "next";
import { Suspense } from "react";
import { DeskView } from "./DeskView";

export const metadata: Metadata = { title: "Today" };

/** The front-desk screen. A static shell: bookings load from /api/desk/overview after sign-in. */
export default function DeskPage() {
  return (
    <Suspense fallback={<p className="px-4 py-12 text-sm text-muted sm:px-8">Loading bookings…</p>}>
      <DeskView />
    </Suspense>
  );
}
