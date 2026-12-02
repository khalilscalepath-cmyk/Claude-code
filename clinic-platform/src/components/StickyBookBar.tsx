"use client";

import { useEffect, useState } from "react";
import { WhatsAppIcon } from "@/components/icons";

/** On phones, keeps "Book a visit" one tap away whenever the booking card is off screen. */
export function StickyBookBar({ whatsappHref, whatsappLabel }: { whatsappHref: string; whatsappLabel: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const card = document.getElementById("book");
    if (!card || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting), {
      threshold: 0.05,
    });
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur transition-transform duration-200 lg:hidden ${
        visible ? "translate-y-0" : "pointer-events-none translate-y-full"
      }`}
      aria-hidden={!visible}
    >
      <div className="mx-auto flex max-w-xl gap-3">
        <a
          href="#book"
          tabIndex={visible ? 0 : -1}
          className="flex flex-1 items-center justify-center rounded-xl bg-brand px-4 py-3 text-lg font-bold text-white"
        >
          Book a visit
        </a>
        <a
          href={whatsappHref}
          tabIndex={visible ? 0 : -1}
          aria-label={whatsappLabel}
          className="flex items-center justify-center rounded-xl border border-line px-4 text-brand"
        >
          <WhatsAppIcon className="size-6" />
        </a>
      </div>
    </div>
  );
}
