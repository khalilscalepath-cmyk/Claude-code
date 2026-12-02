import type { CSSProperties } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { template: "%s · Agency hub", default: "Agency hub" },
  robots: { index: false, follow: false, nocache: true },
};

/** A fixed, quiet palette for the internal hub (graphite neutrals, one deep green accent). */
const HUB_THEME = {
  "--frame": "#191a19",
  "--frame-fg": "#f4f4f1",
  "--frame-muted": "#a7aca8",
  "--canvas": "#f3f3f0",
  "--card": "#ffffff",
  "--raised": "#f6f6f3",
  "--line": "#e2e2dc",
  "--fg": "#191a19",
  "--muted": "#5b605c",
  "--accent": "#1f6b5c",
  "--accent-ink": "#ffffff",
  "--brand": "#1f6b5c",
  "--field": "#8a8e8a",
} as CSSProperties;

export default function AgencyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={HUB_THEME} className="min-h-dvh bg-canvas text-[0.9375rem] text-fg">
      {children}
    </div>
  );
}
