import type { ReactNode } from "react";

/** A calm, centred message for a missing page or an error, in the page's own colours. */
export function ErrorScreen({ eyebrow, title, children, actions }: { eyebrow: string; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-12 text-fg">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-6 sm:p-8">
        <p className="text-sm text-muted">{eyebrow}</p>
        <h1 className="mt-2 text-[1.625rem] leading-tight font-medium">{title}</h1>
        <div className="mt-3 text-[0.9375rem] leading-relaxed text-muted">{children}</div>
        <div className="mt-6 flex flex-col gap-2">{actions}</div>
      </div>
    </main>
  );
}

export const errorPrimary =
  "inline-flex h-12 w-full items-center justify-center rounded-full bg-accent px-5 font-medium text-accent-ink ring-1 ring-fg/10 transition-opacity hover:opacity-90";
export const errorSecondary =
  "inline-flex h-12 w-full items-center justify-center rounded-full border border-line bg-card px-5 font-medium text-fg transition-colors hover:bg-raised";
