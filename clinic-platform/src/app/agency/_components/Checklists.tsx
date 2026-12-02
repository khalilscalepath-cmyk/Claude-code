"use client";

import { CHECKLISTS, progress } from "@/lib/agency/checklists";
import type { Stage } from "@/lib/agency/types";
import { CheckIcon } from "./icons";

const OPEN_FOR: Record<string, Stage[]> = {
  discovery: ["call_booked", "demo_done", "audit_sent"],
  cobuild: ["cobuild_booked"],
  golive: ["cobuild_booked", "live"],
};

export function Checklists({ ticks, stage, onTick, busy }: { ticks: Record<string, string>; stage: Stage; onTick: (id: string, done: boolean) => void; busy: string | null }) {
  return (
    <div className="divide-y divide-line">
      {CHECKLISTS.map((list) => {
        const { done, total } = progress(list, ticks);
        return (
          <details key={list.id} open={OPEN_FOR[list.id]?.includes(stage)} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-3 transition-colors hover:bg-raised [&::-webkit-details-marker]:hidden">
              <span className="flex-1">
                <span className="font-medium">{list.title}</span>
                <span className="ml-2 text-sm text-muted">{list.sop}</span>
              </span>
              <span className={`text-sm tabular-nums ${done === total ? "font-medium text-accent" : "text-muted"}`}>
                {done} of {total}
              </span>
            </summary>
            <div className="px-5 pb-4">
              {list.groups.map((group) => (
                <fieldset key={group.title} className="mt-2">
                  <legend className="mb-1 text-xs text-muted">{group.title}</legend>
                  <ul>
                    {group.items.map((item) => {
                      const at = ticks[item.id];
                      return (
                        <li key={item.id}>
                          <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-raised">
                            <input
                              type="checkbox"
                              className="peer sr-only"
                              checked={Boolean(at)}
                              disabled={busy === item.id}
                              onChange={(e) => onTick(item.id, e.target.checked)}
                            />
                            <span
                              aria-hidden="true"
                              className={`mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fg ${
                                at ? "border-accent bg-accent text-accent-ink" : "border-field bg-card"
                              }`}
                            >
                              {at && <CheckIcon className="size-3.5" />}
                            </span>
                            <span className={`text-sm ${at ? "text-muted" : "text-fg"}`}>{item.label}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
}
