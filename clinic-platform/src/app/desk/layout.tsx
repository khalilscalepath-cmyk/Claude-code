import type { Metadata, Viewport } from "next";
import { getActiveClient } from "@/config/client.config";
import { themeStyle } from "@/lib/theme";

export const metadata: Metadata = {
  title: { template: "%s · Front desk", default: "Front desk" },
  robots: { index: false, follow: false, nocache: true },
};

export function generateViewport(): Viewport {
  return { themeColor: getActiveClient().theme.frame };
}

/** The clinic's own colours (the screen switches to the chosen demo clinic's once loaded). */
export default function DeskLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={themeStyle(getActiveClient().theme)} className="min-h-dvh bg-canvas text-[0.9375rem] text-fg">
      {children}
    </div>
  );
}
