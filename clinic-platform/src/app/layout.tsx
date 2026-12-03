import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { getActiveClient } from "@/config/client.config";
import "./globals.css";

// Atkinson Hyperlegible was designed for low-vision readers: clear letterforms
// on small phone screens, which suits a page patients use to book care.
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  // "optional": text paints once and never re-renders when the font arrives. On a slow
  // first visit the size-matched fallback is shown instead; the font is cached for next time.
  // This keeps the headline (the largest element) from being repainted late, which would
  // push LCP back by over a second on mobile networks.
  display: "optional",
  variable: "--font-atkinson",
  // Next.js has no metrics for this font, so we supply our own size-matched
  // fallback (see globals.css) to stop the text jumping when the font arrives.
  adjustFontFallback: false,
  fallback: ["Atkinson Fallback", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Book a visit",
  formatDetection: { telephone: false },
  // Read by the error screen (a client component), so it can offer the clinic's WhatsApp.
  other: { "clinic-name": getActiveClient().clinic.name, "clinic-whatsapp": getActiveClient().clinic.whatsapp },
};

// Every page must be fully prerendered: this is what keeps first load fast.
export const ensureStatic = "navigation";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${atkinson.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
