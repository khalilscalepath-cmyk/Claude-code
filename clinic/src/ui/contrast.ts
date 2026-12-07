/** WCAG 2.x relative luminance and contrast ratio for #rrggbb colours. */

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const n = Number.parseInt(m[1], 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Parse `--color-name: #hex;` declarations out of tokens.css. */
export function parseColorTokens(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)) {
    if (m[1] && m[2]) out[m[1]] = m[2];
  }
  return out;
}

/** The pairs the design system promises, with their WCAG minimums. */
export const CONTRAST_RULES: { fg: string; bg: string; min: number; use: string }[] = [
  ...["canvas", "surface", "raised"].flatMap((bg) => [
    { fg: "ink", bg, min: 4.5, use: "Body text" },
    { fg: "ink-muted", bg, min: 4.5, use: "Secondary text" },
    { fg: "ink-subtle", bg, min: 4.5, use: "Meta text" },
    { fg: "accent", bg, min: 3, use: "Focus ring, selection" },
    { fg: "line-strong", bg, min: 3, use: "Control outlines" },
  ]),
  { fg: "accent-ink", bg: "accent", min: 4.5, use: "Primary button label" },
  { fg: "accent-ink", bg: "accent-hover", min: 4.5, use: "Primary button label (hover)" },
  { fg: "ink", bg: "accent-soft", min: 4.5, use: "Selected option text" },
  { fg: "positive", bg: "positive-soft", min: 4.5, use: "Success notice" },
  { fg: "caution", bg: "caution-soft", min: 4.5, use: "Caution notice" },
  { fg: "critical", bg: "critical-soft", min: 4.5, use: "Error notice" },
  { fg: "ink", bg: "critical-soft", min: 4.5, use: "Error notice body" },
];
