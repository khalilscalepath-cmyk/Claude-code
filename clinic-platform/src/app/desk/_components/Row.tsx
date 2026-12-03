"use client";

import { useEffect, useRef, useState } from "react";
import { ChatIcon, MoreIcon, PhoneIcon } from "./icons";
import { primaryButton, secondaryButton, type DeskRow, type RowAction } from "./types";

const LABEL: Record<RowAction, string> = {
  confirm: "Confirm",
  complete: "Visit completed",
  undo: "Undo",
  book_again: "Book again",
  no_show: "Didn't come",
  change: "Change time",
  cancel: "Cancel booking",
};

function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

function Menu({ items, onPick, label }: { items: { action: RowAction; label: string }[]; onPick: (action: RowAction) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-muted transition-colors hover:bg-raised hover:text-fg"
      >
        <MoreIcon className="size-[18px]" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-20 min-w-48 rounded-xl border border-line bg-card p-1 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
          {items.map((item) => (
            <button
              key={item.action}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onPick(item.action);
              }}
              className={`flex h-11 w-full items-center rounded-lg px-3 text-left font-medium transition-colors hover:bg-raised ${item.action === "cancel" ? "text-danger" : "text-fg"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** One booking: who, when, where it stands, and the one button the front desk needs next. */
export function Row({
  row,
  isNew,
  showDay,
  now,
  busy,
  onAction,
}: {
  row: DeskRow;
  isNew: boolean;
  /** Show the day next to the time (Coming up and Recent). */
  showDay: boolean;
  /** Server-aligned clock, for "6 min ago" and the Undo countdown. */
  now: number;
  busy: boolean;
  onAction: (row: DeskRow, action: RowAction) => void;
}) {
  const undoLeft = row.undoUntil ? Math.min(60, Math.max(0, Math.ceil((new Date(row.undoUntil).getTime() - now) / 1000))) : 0;
  const primary = row.primary === "undo" && undoLeft === 0 ? null : row.primary;
  const menu = row.menu.map((action) => ({ action, label: action === "cancel" && row.isRequest ? "Cancel request" : LABEL[action] }));
  const closed = row.status === "cancelled" || row.status === "lost";

  return (
    <li className={`flex flex-col gap-3 px-4 py-4 sm:px-5 @xl:flex-row @xl:items-center @xl:gap-4 ${closed ? "opacity-70" : ""}`}>
      <div className="flex min-w-0 flex-1 gap-4">
        <div className="w-20 shrink-0 @xl:w-24">
          {row.appointment && !row.isRequest ? (
            <>
              <p className="text-lg font-medium leading-6 tabular-nums">{row.appointment.time}</p>
              {showDay && <p className="text-sm text-muted">{row.appointment.day}</p>}
            </>
          ) : (
            <>
              <p className="font-medium">Request</p>
              <p className="text-sm text-muted tabular-nums">{ago(row.createdAt, now)}</p>
            </>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{row.name}</span>
            {isNew && <span className="rounded-md bg-frame px-2 py-px text-xs font-medium text-frame-fg">New</span>}
          </p>
          <p className="text-sm text-muted">{row.treatment}</p>
          {row.alert && <p className="mt-1 text-sm font-medium text-danger">{row.alert}</p>}
          <p className="mt-1 text-sm">{row.note}</p>
          {row.tags.length > 0 && <p className="mt-1 text-xs text-muted">{row.tags.join(" · ")}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2 @md:pl-24 @xl:pl-0">
        <a href={row.callUrl} aria-label={`Call ${row.name}, ${row.phoneDisplay}`} title={row.phoneDisplay} className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-muted transition-colors hover:bg-raised hover:text-fg">
          <PhoneIcon className="size-[18px]" />
        </a>
        <a
          href={row.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`WhatsApp ${row.name}`}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-muted transition-colors hover:bg-raised hover:text-fg"
        >
          <ChatIcon className="size-[18px]" />
        </a>
        {primary && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAction(row, primary)}
            className={`${primary === "undo" || primary === "book_again" ? secondaryButton : primaryButton} min-w-0 flex-1 @md:flex-none @md:min-w-40`}
          >
            {primary === "undo" ? `Undo · ${Math.floor(undoLeft / 60)}:${String(undoLeft % 60).padStart(2, "0")}` : LABEL[primary]}
          </button>
        )}
        {menu.length > 0 && <Menu items={menu} onPick={(action) => onAction(row, action)} label={`More for ${row.name}`} />}
      </div>
    </li>
  );
}
