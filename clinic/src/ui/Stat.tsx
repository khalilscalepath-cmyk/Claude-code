import type { ReactNode } from "react";

/** Figures in the serif, labels in plain words. Wrap several in <StatGrid>. */
export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="flex flex-col gap-1 border-t border-line pt-4">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="tabular font-display text-4xl text-ink">{value}</dd>
      {note ? <dd className="text-sm text-ink-subtle">{note}</dd> : null}
    </div>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">{children}</dl>;
}
