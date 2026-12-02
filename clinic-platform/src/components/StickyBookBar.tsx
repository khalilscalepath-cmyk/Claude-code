"use client";

import { useEffect, useState } from "react";

/**
 * The bottom booking bar on phones: the offer on the left, "Book a visit" on the right.
 * It steps aside while the booking card fills the middle of the screen, so it never
 * covers the card's own buttons or the keyboard.
 */
export function StickyBookBar({ offerTitle, offerDetail }: { offerTitle: string; offerDetail: string }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const card = document.getElementById("book");
    if (!card) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = card.getBoundingClientRect();
      const vh = window.innerHeight;
      setVisible(!(rect.top < vh * 0.6 && rect.bottom > vh * 0.4));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-transform duration-200 lg:hidden ${
        visible ? "translate-y-0" : "pointer-events-none translate-y-[130%]"
      }`}
      aria-hidden={!visible}
    >
      <div className="frame-surface mx-auto flex max-w-xl items-center gap-3 rounded-full p-1.5 pl-5 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.6)]">
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-extrabold text-accent">{offerTitle}</p>
          <p className="truncate text-xs text-frame-muted">{offerDetail}</p>
        </div>
        <a
          href="#book"
          tabIndex={visible ? 0 : -1}
          className="on-frame flex h-12 shrink-0 items-center justify-center rounded-full bg-accent px-6 text-lg font-bold text-accent-ink"
        >
          Book a visit
        </a>
      </div>
    </div>
  );
}
