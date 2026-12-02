/** WCAG 2.x colour contrast helpers, used to check every clinic's colours at build time. */

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** 1 (no contrast) to 21 (black on white). WCAG AA: 4.5 for text, 3 for UI boundaries. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Blend two colours: weight 1 = all `a`, 0 = all `b`. */
export function mixHex(a: string, b: string, weight: number): string {
  const ca = rgb(a);
  const cb = rgb(b);
  return `#${ca
    .map((v, i) => Math.round(v * weight + cb[i] * (1 - weight)).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Colours derived from a clinic's theme. The same values feed the CSS and the contrast check. */
export function derivedColors(theme: { brand: string; frame: string; card: string; muted: string }) {
  return {
    /** The clinic's colour glowing in the dark frame. */
    glow: mixHex(theme.brand, theme.frame, 0.5),
    /** Borders of form fields: must stand out 3:1 from the card (WCAG 1.4.11). */
    field: mixHex(theme.muted, theme.card, 0.8),
  };
}
