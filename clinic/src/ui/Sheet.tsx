"use client";

import { type ReactNode, useId, useRef } from "react";
import { Button } from "./Button";

/**
 * Secondary tasks (change a booking, add a note). Native <dialog>: focus is trapped,
 * Esc closes, the page behind is inert. Bottom sheet on phones, centred panel from md up.
 */
export function Sheet({
  triggerLabel,
  title,
  children,
}: {
  triggerLabel: string;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = () => ref.current?.close();

  return (
    <>
      <Button variant="secondary" onClick={() => ref.current?.showModal()}>
        {triggerLabel}
      </Button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: backdrop tap is a pointer shortcut; keyboard users close with Esc (native) or the Close button */}
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        className="mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none rounded-t-lg bg-raised p-0 text-ink shadow-overlay backdrop:bg-canvas/80 md:m-auto md:max-w-md md:rounded-lg"
        onClick={(e) => {
          // Tap outside the panel (on the backdrop) closes it; Esc is handled natively.
          if (e.target === ref.current) close();
        }}
      >
        <div className="flex flex-col gap-5 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <h2 id={titleId} className="font-display text-3xl">
            {title}
          </h2>
          {children}
          <div className="flex justify-start">
            <Button variant="quiet" onClick={close}>
              Close
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
