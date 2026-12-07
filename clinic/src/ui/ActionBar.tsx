import type { ReactNode } from "react";

/**
 * Holds the screen's one primary action. Sticks to the bottom edge on phones (thumb reach),
 * sits inline from md up. Put the primary button first; an optional note goes under it.
 */
export function ActionBar({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div className="sticky bottom-0 z-10 mt-8 border-t border-line bg-canvas pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:pb-0">
      <div className="flex flex-col gap-3">{children}</div>
      {note ? <p className="mt-3 text-sm text-ink-muted">{note}</p> : null}
    </div>
  );
}
