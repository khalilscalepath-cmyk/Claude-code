import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { displayFont, sansFont } from "@/ui/fonts";
import { THEME_COLOR } from "@/ui/theme-color";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Clinic", template: "%s" },
  // Nothing is indexable until a page opts in (patient booking pages will, in Phase 1).
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark",
  themeColor: THEME_COLOR,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${displayFont.variable} ${sansFont.variable}`}>
      <body>{children}</body>
    </html>
  );
}
