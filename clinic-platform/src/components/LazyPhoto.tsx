"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

/**
 * A photo that is only requested once its box is near the screen, and never before the
 * page has painted. This keeps the top photo and headline from competing with photos the
 * visitor hasn't scrolled to yet (important on slow mobile connections).
 * The box shows `placeholderClassName` until the photo is added.
 */
export function LazyPhoto({
  src,
  sizes,
  className = "object-cover",
  wrapperClassName = "absolute inset-0",
  rootMargin = "200px",
}: {
  src: string;
  sizes: string;
  className?: string;
  wrapperClassName?: string;
  rootMargin?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShow(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin]);

  return (
    <span ref={ref} aria-hidden="true" className={`block overflow-hidden ${wrapperClassName}`}>
      {show && <Image src={src} alt="" fill sizes={sizes} className={className} />}
    </span>
  );
}
