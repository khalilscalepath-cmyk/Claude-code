"use client";

import { useEffect } from "react";
import { primaryButton, secondaryButton } from "./_components/types";

/** The front-desk screen failed to show. Nothing was changed; try again or reload. */
export default function DeskError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    const digest = error instanceof Error && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
    console.error(`[desk] screen error${digest ? ` ${digest}` : ""}`);
  }, [error]);
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-6">
        <h1 className="text-xl font-medium">The front desk didn&apos;t load</h1>
        <p className="mt-2 text-muted">Nothing was changed. Try again; if it keeps happening, reload the page or check the internet connection.</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={() => retry()} className={`${primaryButton} sm:flex-1`}>
            Try again
          </button>
          <button type="button" onClick={() => window.location.reload()} className={`${secondaryButton} sm:flex-1`}>
            Reload
          </button>
        </div>
      </div>
    </main>
  );
}
