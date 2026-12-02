/** Marks placeholder details on demo pages. Renders nothing for live clinics. */
export function DemoTag({ show, tone = "light" }: { show: boolean; tone?: "light" | "frame" }) {
  if (!show) return null;
  return (
    <span
      className={`ml-1.5 inline-block rounded-full border px-2 py-px align-middle text-[0.6875rem] font-bold ${
        tone === "frame" ? "ml-0 border-white/15 text-frame-muted" : "border-line text-muted"
      }`}
    >
      [DEMO DATA]
    </span>
  );
}
