import type { CSSProperties } from "react";
import type { ClientConfig } from "@/config/client.config";

/** Turns a clinic's colours into CSS variables that Tailwind's theme tokens read. */
export function themeStyle(theme: ClientConfig["theme"]): CSSProperties {
  return {
    "--brand": theme.brand,
    "--ink": theme.ink,
    "--surface": theme.surface,
    "--card": theme.card,
    "--line": theme.line,
    "--voucher": theme.voucher,
    "--voucher-ink": theme.voucherInk,
  } as CSSProperties;
}
