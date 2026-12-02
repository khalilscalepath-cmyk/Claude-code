import Link from "next/link";

export interface DemoLink {
  href: string;
  label: string;
  active: boolean;
}

/** Shown only on demo pages: labels the data as placeholders and switches clinic type instantly. */
export function DemoBar({ links }: { links: DemoLink[] }) {
  return (
    <div className="bg-ink text-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 text-sm sm:py-2">
        <p>
          <strong className="font-bold">[DEMO DATA]</strong>{" "}
          <span className="hidden min-[420px]:inline">Sample clinic.</span>{" "}
          <span className="hidden sm:inline">Names, prices and numbers are placeholders.</span>
        </p>
        <nav aria-label="Switch demo clinic" className="flex shrink-0 rounded-full bg-surface/15 p-0.5">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.active ? "page" : undefined}
              className={
                link.active
                  ? "rounded-full bg-surface px-3 py-1 font-bold text-ink"
                  : "rounded-full px-3 py-1 text-surface/85 hover:text-surface"
              }
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
