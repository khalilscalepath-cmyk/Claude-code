"use client";

import { useEffect } from "react";
import { Banner, Button } from "../_components/ui";

/** A hub page failed to show. The navigation stays, so the rest of the hub is still reachable. */
export default function HubError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    const digest = error instanceof Error && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
    console.error(`[agency] page error${digest ? ` ${digest}` : ""}`);
  }, [error]);
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <Banner tone="error">This page didn&apos;t load. Nothing was changed.</Banner>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => retry()}>
          Try again
        </Button>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    </div>
  );
}
