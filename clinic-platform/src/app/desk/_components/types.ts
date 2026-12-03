import type { CSSProperties } from "react";
import type { DeskOverview } from "@/lib/desk/view";

export type { DeskDay, DeskMetrics, DeskRow, RowAction } from "@/lib/desk/view";

export interface DeskClinic {
  id: string;
  name: string;
  category: "dental" | "medspa";
  demo: boolean;
  locale: "NG" | "US";
  timeZone: string;
  address: string;
  mapsUrl: string;
  bookedTemplate: string;
  theme: CSSProperties;
  treatments: { id: string; name: string }[];
}

export type OverviewResponse = DeskOverview & {
  ok: true;
  clinic: DeskClinic;
  clinics: { id: string; name: string }[];
  storage: "database" | "sandbox";
  signIn: "pin" | "agency";
};

export const primaryButton =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-4 font-medium text-accent-ink transition-colors hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 font-medium text-fg transition-colors hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50";
export const quietButton =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-3 font-medium text-muted transition-colors hover:bg-raised hover:text-fg disabled:opacity-50";
export const inputClass =
  "h-11 w-full rounded-lg border border-line bg-card px-3 text-[0.9375rem] text-fg placeholder:text-muted/70 hover:border-field";
