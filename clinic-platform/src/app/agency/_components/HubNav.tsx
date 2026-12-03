"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuditIcon, ClinicsIcon, DemoIcon, PlaybookIcon, SignOutIcon, SourcesIcon, TodayIcon } from "./icons";

const LINKS = [
  { href: "/agency", label: "Today", Icon: TodayIcon },
  { href: "/agency/prospects", label: "Clinics", Icon: ClinicsIcon },
  { href: "/agency/audit", label: "Audit", Icon: AuditIcon },
  { href: "/agency/sources", label: "Sources", Icon: SourcesIcon },
  { href: "/agency/playbook", label: "Playbook", Icon: PlaybookIcon },
  { href: "/agency/demo", label: "Demo", Icon: DemoIcon },
] as const;

export async function signOut() {
  await fetch("/api/agency/session", { method: "DELETE" }).catch(() => null);
  location.assign(new URL("/agency/login", location.origin).href);
}

export function HubNav() {
  const pathname = usePathname();
  const active = (href: string) => (href === "/agency" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <>
      <nav aria-label="Hub" className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-card px-3 py-5 md:flex print:hidden">
        <div className="px-3 pb-6">
          <p className="font-medium">Clinic Growth</p>
          <p className="text-sm text-muted">Agency hub</p>
        </div>
        <ul className="flex flex-col gap-1">
          {LINKS.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={active(href) ? "page" : undefined}
                className={`flex h-9 items-center gap-3 rounded-lg px-3 transition-colors ${
                  active(href) ? "bg-raised font-medium text-fg shadow-[inset_0_0_0_1px_var(--line)]" : "text-muted hover:bg-raised hover:text-fg"
                }`}
              >
                <Icon className="size-[18px] shrink-0" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={signOut}
          className="mt-auto flex h-9 items-center gap-3 rounded-lg px-3 text-muted transition-colors hover:bg-raised hover:text-fg"
        >
          <SignOutIcon className="size-[18px] shrink-0" />
          Sign out
        </button>
      </nav>

      <nav aria-label="Hub" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
        <ul className="grid grid-cols-6">
          {LINKS.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={active(href) ? "page" : undefined}
                className={`flex h-14 flex-col items-center justify-center gap-1 text-[0.6875rem] transition-colors ${
                  active(href) ? "font-medium text-fg" : "text-muted"
                }`}
              >
                <Icon className="size-5" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
