"use client";

import { useState } from "react";
import { inputClass } from "./ui";

/** A number field that lets you clear it while typing; reports null when empty. */
export function NumInput({
  value,
  onChange,
  scale = 1,
  decimals = 0,
  suffix,
  label,
  className = "",
  placeholder,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  /** Shown value = stored value × scale (100 for percentages). */
  scale?: number;
  decimals?: number;
  suffix?: string;
  label: string;
  className?: string;
  placeholder?: string;
}) {
  const show = (v: number | null) => (v === null ? "" : String(Number((v * scale).toFixed(decimals))));
  const [text, setText] = useState(show(value));
  const [shown, setShown] = useState(value);
  // The value changed from outside (not from typing here): show the new one.
  if (value !== shown) {
    setShown(value);
    const typed = text.replace(/[,₦\s%]/g, "");
    if (typed === "" ? value !== null : Number(typed) / scale !== value) setText(show(value));
  }

  return (
    <span className={`relative flex items-center ${className}`}>
      <input
        aria-label={label}
        inputMode={decimals ? "decimal" : "numeric"}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          const raw = e.target.value.replace(/[,₦\s%]/g, "");
          if (raw === "") return onChange(null);
          const n = Number(raw);
          if (Number.isFinite(n)) onChange(Number((n / scale).toFixed(decimals + (scale === 100 ? 2 : 0))));
        }}
        className={`${inputClass} tabular-nums ${suffix ? "pr-10" : ""}`}
      />
      {suffix && <span className="pointer-events-none absolute right-3 text-sm text-muted">{suffix}</span>}
    </span>
  );
}
