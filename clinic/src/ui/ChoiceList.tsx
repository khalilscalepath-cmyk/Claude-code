import { cn } from "./cn";

export type Choice = { value: string; title: string; meta?: string };

/**
 * A list of large, fully tappable radio rows. Native radios underneath, so keyboard
 * (arrow keys), forms and screen readers work with zero JavaScript.
 */
export function ChoiceList({
  name,
  legend,
  hideLegend = false,
  choices,
  defaultValue,
}: {
  name: string;
  legend: string;
  hideLegend?: boolean;
  choices: Choice[];
  defaultValue?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className={cn("mb-3 text-base font-semibold text-ink", hideLegend && "sr-only")}>
        {legend}
      </legend>
      <div className="flex flex-col gap-2">
        {choices.map((c) => (
          <label
            key={c.value}
            className="group relative flex min-h-16 cursor-pointer items-center gap-4 rounded-md border border-line bg-surface px-4 py-3 transition-colors duration-150 hover:border-line-strong has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
          >
            <input
              type="radio"
              name={name}
              value={c.value}
              defaultChecked={c.value === defaultValue}
              required
              className="peer sr-only"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-lg font-semibold text-ink">{c.title}</span>
              {c.meta ? <span className="text-sm text-ink-muted">{c.meta}</span> : null}
            </span>
            <span
              aria-hidden
              className="grid size-5 shrink-0 place-items-center rounded-full border border-line-strong group-has-[:checked]:border-accent"
            >
              <span className="size-2.5 scale-0 rounded-full bg-accent transition-transform duration-150 group-has-[:checked]:scale-100" />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
