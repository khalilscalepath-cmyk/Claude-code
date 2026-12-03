import type { Metadata } from "next";
import { StarIcon } from "@/components/icons";
import { clientConfig } from "@/config/client.config";
import { themeStyle } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Google review link",
  robots: { index: false, follow: false },
};

/** Where "Leave a Google review" lands for the demo clinics, which have no Google profile. */
export default function ReviewDemoPage() {
  return (
    <main style={themeStyle(clientConfig.theme)} className="grid min-h-dvh place-items-center bg-canvas px-6 py-12 text-fg">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-6 sm:p-8">
        <StarIcon className="size-5 text-muted" />
        <h1 className="mt-4 text-xl font-medium">This is where the Google review form opens</h1>
        <p className="mt-3 text-muted">
          On a real clinic&apos;s page, this button opens their own Google review form, ready for the patient to pick
          the stars and write a line. The demo clinics aren&apos;t on Google, so you land here instead.
        </p>
        <p className="mt-4 inline-block rounded-md border border-line px-2 py-px text-[0.6875rem] font-medium text-muted">[DEMO DATA]</p>
      </div>
    </main>
  );
}
