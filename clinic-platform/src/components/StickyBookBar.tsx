"use client";

import { useEffect, useState } from "react";
import { WhatsAppIcon } from "@/components/icons";

/**
 * The bottom action bar on phones: "Book a visit" is always one tap away.
 * It steps aside while the booking card fills the middle of the screen, so it
 * never covers the card's own buttons or the keyboard.
 */
export function StickyBookBar({ whatsappHref, whatsappLabel }: { whatsappHref: string; whatsappLabel: string }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const card = document.getElementById("book");
    if (!card) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = card.getBoundingClientRect();
      const vh = window.innerHeight;
      const cardInMiddle = rect.top < vh * 0.6 && rect.bottom > vh * 0.4;
      setVisible(!cardInMiddle);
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
      className={`fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-canvas via-canvas/85 to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] transition-transform duration-200 lg:hidden ${
        visible ? "translate-y-0" : "pointer-events-none translate-y-full"
      }`}
      aria-hidden={!visible}
    >
      <div className="mx-auto flex max-w-xl items-center gap-2 rounded-full border border-line bg-raised p-1.5 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.8)]">
        <a
          href={whatsappHref}
          tabIndex={visible ? 0 : -1}
          aria-label={whatsappLabel}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-card text-fg"
        >
          <WhatsAppIcon className="size-6" />
        </a>
        <a
          href="#book"
          tabIndex={visible ? 0 : -1}
          className="flex h-12 flex-1 items-center justify-center rounded-full bg-accent text-lg font-bold text-accent-ink"
        >
          Book a visit
        </a>
      </div>
    </div>
  );
}
