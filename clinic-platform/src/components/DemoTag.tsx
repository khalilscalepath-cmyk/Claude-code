/** Marks placeholder details on demo pages. Renders nothing for live clinics. */
export function DemoTag({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-1.5 inline-block rounded-full border border-line px-2 py-px align-middle text-[0.6875rem] font-bold text-muted">
      [DEMO DATA]
    </span>
  );
}
