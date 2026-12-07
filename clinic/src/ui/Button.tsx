import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "quiet";
type Size = "md" | "lg";

const base =
  "inline-flex select-none items-center justify-center gap-2 rounded-md font-semibold transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-45";

const sizes: Record<Size, string> = {
  md: "min-h-11 px-4 text-base",
  lg: "min-h-13 px-6 text-lg",
};

const variants: Record<Variant, string> = {
  // The accent is reserved for the one primary action on a screen.
  primary: "bg-accent text-accent-ink hover:bg-accent-hover",
  secondary: "border border-line-strong text-ink hover:border-ink-subtle hover:bg-raised",
  quiet:
    "px-1 text-ink-muted underline decoration-line-strong decoration-1 underline-offset-4 hover:text-ink hover:decoration-ink",
};

export function buttonClasses(
  variant: Variant = "primary",
  size: Size = "md",
  block = false,
): string {
  return cn(base, sizes[size], variants[variant], block && "w-full");
}

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  type?: "button" | "submit";
  /** Shows `busyLabel` (e.g. "Booking…") and blocks double submits. */
  busy?: boolean;
  busyLabel?: string;
};

export function Button({
  variant = "primary",
  size = "md",
  block = false,
  type = "button",
  busy = false,
  busyLabel,
  className,
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type === "submit" ? "submit" : "button"}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      className={cn(buttonClasses(variant, size, block), className)}
      {...rest}
    >
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  block = false,
  className,
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  block?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={cn(buttonClasses(variant, size, block), className)}>
      {children}
    </Link>
  );
}
