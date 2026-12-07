import { cn } from "./cn";

/** "Step 2 of 3 · Choose a time" with a quiet segmented bar. Text carries the meaning. */
export function Steps({
  current,
  total,
  label,
}: {
  current: number;
  total: number;
  label: string;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-sm text-ink-muted">
        <span className="tabular">
          Step {current} of {total}
        </span>
        <span aria-hidden> · </span>
        <span className="font-semibold text-ink">{label}</span>
      </p>
      <div aria-hidden className="flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length decorative segments
            key={i}
            className={cn("h-1 flex-1 rounded-sm", i < current ? "bg-accent" : "bg-line")}
          />
        ))}
      </div>
    </div>
  );
}
