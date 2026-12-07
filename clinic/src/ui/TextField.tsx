import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

type Common = {
  id: string;
  label: string;
  /** Shown under the label, before the input — what we need and why. */
  hint?: string;
  error?: string;
  /** Mark the few optional fields instead of starring every required one. */
  optional?: boolean;
};

const control =
  "w-full rounded-md border border-line-strong bg-surface px-4 text-lg text-ink transition-colors duration-150 placeholder:text-ink-subtle hover:border-ink-subtle aria-[invalid=true]:border-critical";

function describedBy(id: string, hint?: string, error?: string) {
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

function Frame({
  id,
  label,
  hint,
  error,
  optional,
  children,
}: Common & { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-base font-semibold text-ink">
        {label}
        {optional ? <span className="font-normal text-ink-subtle"> (optional)</span> : null}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-semibold text-critical">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({
  id,
  label,
  hint,
  error,
  optional,
  className,
  ...input
}: Common & Omit<InputHTMLAttributes<HTMLInputElement>, "id">) {
  return (
    <Frame id={id} label={label} hint={hint} error={error} optional={optional}>
      <input
        id={id}
        aria-describedby={describedBy(id, hint, error)}
        aria-invalid={error ? true : undefined}
        required={!optional}
        className={cn(control, "min-h-13", className)}
        {...input}
      />
    </Frame>
  );
}

export function TextArea({
  id,
  label,
  hint,
  error,
  optional,
  className,
  ...input
}: Common & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">) {
  return (
    <Frame id={id} label={label} hint={hint} error={error} optional={optional}>
      <textarea
        id={id}
        aria-describedby={describedBy(id, hint, error)}
        aria-invalid={error ? true : undefined}
        required={!optional}
        rows={4}
        className={cn(control, "py-3", className)}
        {...input}
      />
    </Frame>
  );
}
