"use client";

import { useEffect } from "react";

/**
 * Last resort when the whole page shell fails. It renders its own document without the site's
 * styles, so it's styled inline and kept to one message and two ways forward.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    const digest = error instanceof Error && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
    console.error(`[page] error in the page shell${digest ? ` ${digest}` : ""}`);
  }, [error]);
  const button = { display: "block", width: "100%", height: 48, borderRadius: 999, fontSize: 16, fontWeight: 500, cursor: "pointer" } as const;
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#eeebe3", color: "#1a1c1a", fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}>
        <title>Something went wrong</title>
        <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
          <div style={{ maxWidth: 420, width: "100%", background: "#fffdf8", border: "1px solid #e2ddd2", borderRadius: 16, padding: 24 }}>
            <h1 style={{ fontSize: 26, lineHeight: 1.2, fontWeight: 500, margin: 0 }}>Something went wrong on our side</h1>
            <p style={{ color: "#5f655f", lineHeight: 1.5, margin: "12px 0 24px" }}>Please try again. If it keeps happening, come back in a few minutes.</p>
            <button type="button" onClick={() => retry()} style={{ ...button, border: "none", background: "#d7f04a", color: "#1a1c1a" }}>
              Try again
            </button>
            {/* A full page load on purpose: the root layout itself failed, so start clean. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ ...button, marginTop: 8, lineHeight: "46px", textAlign: "center", textDecoration: "none", border: "1px solid #e2ddd2", color: "#1a1c1a", boxSizing: "border-box" }}>
              Back to the booking page
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
