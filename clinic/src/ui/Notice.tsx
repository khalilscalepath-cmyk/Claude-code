import type { ReactNode } from "react";
import { cn } from "./cn";

type Tone = "neutral" | "positive" | "caution" | "critical";

const box: Record<Tone, string> = {
  neutral: "border-line bg-surface",
  positive: "border-transparent bg-positive-soft",
  caution: "border-transparent bg-caution-soft",
  critical: "border-transparent bg-critical-soft",
};

const heading: Record<Tone, string> = {
  neutral: "text-ink",
  positive: "text-positive",
  caution: "text-caution",
  critical: "text-critical",
};

/**
 * What happened, then what happens next. No icons — the title says it.
 * Set `live` only for notices that appear after an action (e.g. a form error).
 */
export function Notice({
  tone = "neutral",
  title,
  children,
  live = false,
}: {
  tone?: Tone;
  title: string;
  children?: ReactNode;
  live?: boolean;
}) {
  return (
    <div
      role={live ? (tone === "critical" ? "alert" : "status") : undefined}
      className={cn("rounded-md border px-4 py-3.5", box[tone])}
    >
      <p className={cn("text-base font-semibold", heading[tone])}>{title}</p>
      {children ? <div className="mt-1 text-base text-ink">{children}</div> : null}
    </div>
  );
}
