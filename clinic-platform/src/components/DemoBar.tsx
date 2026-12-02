import Link from "next/link";

export interface DemoLink {
  href: string;
  label: string;
  active: boolean;
}

/** Shown only on demo pages: labels the data as placeholders and switches clinic type instantly. */
export function DemoBar({ links }: { links: DemoLink[] }) {
  return (
    <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pt-3">
      <p className="rounded-md border border-white/15 px-2 py-1 text-xs font-medium text-frame-muted">
        [DEMO DATA]
        <span className="hidden font-normal min-[420px]:inline"> Sample clinic</span>
        <span className="hidden font-normal md:inline">. Names, photos, prices and numbers are placeholders.</span>
      </p>
      <nav aria-label="Switch demo clinic" className="flex shrink-0 rounded-full border border-white/10 bg-white/[0.06] p-1">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={link.active ? "page" : undefined}
            className={
              link.active
                ? "rounded-full bg-frame-fg px-4 py-1.5 text-sm font-medium text-frame"
                : "rounded-full px-4 py-1.5 text-sm text-frame-muted transition-colors hover:text-frame-fg"
            }
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
