import localFont from "next/font/local";

// Self-hosted (no third-party font requests), preloaded, with metric-matched fallbacks
// so text doesn't jump when the web font arrives. Both families are SIL OFL licensed.

/** Newsreader — editorial serif for page titles and key figures. */
export const displayFont = localFont({
  src: "../../node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2",
  variable: "--font-newsreader",
  weight: "200 800",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

/** Atkinson Hyperlegible Next — designed for low-vision readers; everything else. */
export const sansFont = localFont({
  src: "../../node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2",
  variable: "--font-atkinson",
  weight: "200 800",
  display: "swap",
  adjustFontFallback: "Arial",
});
