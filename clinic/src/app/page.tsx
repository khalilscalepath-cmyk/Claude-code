import Link from "next/link";
import { requireInternalRoutes } from "@/lib/internal";

export const dynamic = "force-dynamic";

/**
 * <Link> is for pages. An API route behind <Link> gets prefetched as if it were a page,
 * and in production that request never settles — so JSON endpoints get a plain <a>.
 */
function LinkFor(props: { href: string; className: string; children: React.ReactNode }) {
  return props.href.startsWith("/api/") ? <a {...props} /> : <Link {...props} />;
}

// Phase 0 has no patient pages yet. In production this is a 404 until Phase 1 ships.
export default function Home() {
  requireInternalRoutes();
  const links = [
    { href: "/kit", title: "Kit", note: "Tokens, parts and patterns every screen uses" },
    {
      href: "/dev/outbox",
      title: "Outbox",
      note: "Every message the sample clinic sent, held or blocked — and why",
    },
    {
      href: "/api/health",
      title: "Health",
      note: "Database, queue and configuration checks (JSON)",
    },
  ];
  return (
    <main className="mx-auto flex min-h-dvh max-w-reading flex-col justify-center px-5 py-16">
      <p className="text-sm text-ink-muted">Clinic growth platform · Phase 0</p>
      <h1 className="mt-3 font-display text-5xl text-ink">Foundations</h1>
      <ul className="mt-10 flex flex-col border-t border-line">
        {links.map((l) => (
          <li key={l.href} className="border-b border-line">
            <LinkFor href={l.href} className="group flex flex-col gap-1 py-5">
              <span className="text-xl font-semibold text-ink underline decoration-line-strong underline-offset-4 group-hover:decoration-ink">
                {l.title}
              </span>
              <span className="text-base text-ink-muted">{l.note}</span>
            </LinkFor>
          </li>
        ))}
      </ul>
    </main>
  );
}
