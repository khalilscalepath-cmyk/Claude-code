import type { CSSProperties } from "react";
import type { ClientConfig } from "@/config/client.config";
import { derivedColors } from "@/lib/contrast";

/** Turns a clinic's colours into CSS variables that Tailwind's theme tokens read. */
export function themeStyle(theme: ClientConfig["theme"]): CSSProperties {
  const { glow, field } = derivedColors(theme);
  return {
    "--canvas": theme.background,
    "--card": theme.card,
    "--raised": theme.raised,
    "--line": theme.line,
    "--fg": theme.text,
    "--muted": theme.muted,
    "--accent": theme.accent,
    "--accent-ink": theme.accentInk,
    "--brand": theme.brand,
    "--glow": glow,
    "--field": field,
  } as CSSProperties;
}
