import type { ReactNode } from "react";
import { cn } from "./cn";

export type TagTone = "neutral" | "positive" | "caution" | "critical" | "accent";

const tones: Record<TagTone, string> = {
  neutral: "bg-raised text-ink-muted",
  positive: "bg-positive-soft text-positive",
  caution: "bg-caution-soft text-caution",
  critical: "bg-critical-soft text-critical",
  accent: "bg-accent-soft text-ink",
};

/** A short status label in plain words. Sparingly: one per row at most. */
export function Tag({ tone = "neutral", children }: { tone?: TagTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-semibold",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}
