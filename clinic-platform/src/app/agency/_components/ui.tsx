import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { stageLabel, type Stage } from "@/lib/agency/types";

type Variant = "primary" | "secondary" | "quiet" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-accent/90",
  secondary: "border border-line bg-card text-fg hover:bg-raised",
  quiet: "text-muted hover:bg-raised hover:text-fg",
  danger: "text-danger hover:bg-danger/5",
};

export function buttonClass(variant: Variant = "secondary", size: "sm" | "md" = "md") {
  return `inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
    size === "sm" ? "h-8 px-3 text-sm" : "h-10 px-4 text-[0.9375rem]"
  } ${VARIANTS[variant]}`;
}

export function Button({ variant = "secondary", size = "md", className = "", type = "button", ...rest }: ComponentProps<"button"> & { variant?: Variant; size?: "sm" | "md" }) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
}

export function ButtonLink({ variant = "secondary", size = "md", className = "", ...rest }: ComponentProps<typeof Link> & { variant?: Variant; size?: "sm" | "md" }) {
  return <Link className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
}

export const inputClass =
  "h-10 w-full rounded-lg border border-line bg-card px-3 text-[0.9375rem] text-fg placeholder:text-muted/70 hover:border-field disabled:opacity-60";

export function Field({ label, hint, error, children, className = "" }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-sm font-medium text-fg">{label}</span>
      {children}
      {hint && !error && <span className="text-xs text-muted">{hint}</span>}
      {error && <span className="text-xs text-danger">{error}</span>}
    </label>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-card ${className}`}>{children}</section>;
}

export function CardHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-base font-medium">{title}</h2>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-medium text-fg">{title}</h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

const STAGE_DOT: Record<Stage, string> = {
  new: "bg-field",
  audited: "bg-field",
  audit_sent: "bg-field",
  call_booked: "bg-[#b7791f]",
  demo_done: "bg-[#b7791f]",
  cobuild_booked: "bg-[#b7791f]",
  live: "bg-accent",
  lost: "bg-danger",
};

export function StagePill({ stage }: { stage: Stage }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-line px-2 py-0.5 text-xs text-muted">
      <span aria-hidden="true" className={`size-1.5 rounded-full ${STAGE_DOT[stage]}`} />
      {stageLabel(stage)}
    </span>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  size = "md",
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  size?: "sm" | "md";
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex w-fit rounded-lg border border-line bg-raised p-0.5">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={`rounded-md px-3 font-medium transition-colors ${size === "sm" ? "h-7 text-sm" : "h-8 text-sm"} ${
              on ? "bg-card text-fg shadow-[0_0_0_1px_var(--line)]" : "text-muted hover:text-fg"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Banner({ tone = "info", children }: { tone?: "info" | "warn" | "error" | "ok"; children: ReactNode }) {
  const tones = {
    info: "border-line bg-raised text-fg",
    warn: "border-[#e6d3a8] bg-[#fbf6ea] text-fg",
    error: "border-danger/30 bg-danger/5 text-danger",
    ok: "border-accent/30 bg-accent/5 text-fg",
  };
  return <div className={`rounded-lg border px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>;
}

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-card px-5 py-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

export function Loading({ what }: { what: string }) {
  return <p className="py-8 text-sm text-muted">Loading {what}…</p>;
}

export function SandboxNote({ storage }: { storage: "database" | "sandbox" | undefined }) {
  if (storage !== "sandbox") return null;
  return (
    <Banner tone="warn">
      <span className="font-medium">Sandbox.</span> The clinics marked [DEMO DATA] are made up, and changes are lost on
      redeploy. Add <code className="text-[0.8125rem]">DATABASE_URL</code> in Vercel to keep real clinics.
    </Banner>
  );
}
