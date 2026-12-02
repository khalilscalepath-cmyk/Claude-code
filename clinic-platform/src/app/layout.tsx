import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import "./globals.css";

// Atkinson Hyperlegible was designed for low-vision readers: clear letterforms
// on small phone screens, which suits a page patients use to book care.
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-atkinson",
  // Next.js has no metrics for this font, so we supply our own size-matched
  // fallback (see globals.css) to stop the text jumping when the font arrives.
  adjustFontFallback: false,
  fallback: ["Atkinson Fallback", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Book a visit",
  formatDetection: { telephone: false },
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
