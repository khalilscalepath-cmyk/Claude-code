import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { CHECKLISTS } from "@/lib/agency/checklists";
import { PHASE2 } from "@/lib/phase2";
import { Markdown, slugify } from "../../_components/Markdown";
import { Card, CardHeader, PageHeader } from "../../_components/ui";

export const metadata: Metadata = { title: "Playbook" };

export default function PlaybookPage() {
  // Read once at build time (the page is prerendered), so it always matches this deploy's docs/SOPs.md.
  const source = readFileSync(join(process.cwd(), "docs", "SOPs.md"), "utf8");
  const sops = [...source.matchAll(/^## (.+)$/gm)].map((m) => m[1]);

  return (
    <>
      <PageHeader title="Playbook" sub="The SOPs from docs/SOPs.md, and the checklists you tick on each clinic." />
      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="SOPs" className="lg:sticky lg:top-8 lg:self-start">
          <ul className="flex flex-col gap-1 text-sm">
            {sops.map((title) => (
              <li key={title}>
                <a href={`#${slugify(title)}`} className="block rounded-lg px-3 py-2 text-muted transition-colors hover:bg-card hover:text-fg">
                  {title.replace(/\s*\(.*\)$/, "")}
                </a>
              </li>
            ))}
            <li>
              <a href="#checklists" className="block rounded-lg px-3 py-2 text-muted transition-colors hover:bg-card hover:text-fg">
                Checklists
              </a>
            </li>
            <li>
              <a href="#coming-soon" className="block rounded-lg px-3 py-2 text-muted transition-colors hover:bg-card hover:text-fg">
                Coming soon
              </a>
            </li>
          </ul>
        </nav>
        <div className="min-w-0">
          <article className="rounded-xl border border-line bg-card px-5 py-6 leading-relaxed md:px-10 md:py-8">
            <Markdown source={source} />
          </article>

          <h2 id="checklists" className="mt-10 mb-4 scroll-mt-6 text-xl font-medium">
            Checklists
          </h2>
          <div className="grid gap-4 xl:grid-cols-3">
            {CHECKLISTS.map((list) => (
              <Card key={list.id}>
                <CardHeader title={list.title} sub={list.sop} />
                <div className="px-5 py-4">
                  {list.groups.map((g) => (
                    <div key={g.title} className="mb-3 last:mb-0">
                      <p className="mb-1 text-xs text-muted">{g.title}</p>
                      <ul className="flex flex-col gap-1 text-sm">
                        {g.items.map((item) => (
                          <li key={item.id} className="flex gap-2">
                            <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-field" />
                            {item.label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>

          <h2 id="coming-soon" className="mt-10 mb-4 scroll-mt-6 text-xl font-medium">
            Coming soon
          </h2>
          <Card>
            <CardHeader title="Phase 2" sub="Done by hand for now, with the SOP. Not on the clinic's pages or the front desk until it's built and agreed." />
            <ul className="divide-y divide-line">
              {PHASE2.map((item) => (
                <li key={item.id} className="grid gap-1 px-5 py-4 md:grid-cols-[200px_minmax(0,1fr)] md:gap-6">
                  <p>
                    <span className="block font-medium">{item.title}</span>
                    <span className="block text-sm text-muted">{item.sop}, by hand today</span>
                  </p>
                  <div className="text-sm">
                    <p>{item.what}</p>
                    <p className="mt-1 text-muted">Needs: {item.needs}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
