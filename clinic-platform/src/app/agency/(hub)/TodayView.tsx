"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { STAGES, type Stage } from "@/lib/agency/types";
import { api, errorText, type ProspectsResponse } from "../_components/client";
import { dueLabel, lagosToday, longToday, naira, secondsLabel, daysBetween } from "../_components/format";
import { signOut } from "../_components/HubNav";
import { PlusIcon, SignOutIcon } from "../_components/icons";
import { Banner, Button, ButtonLink, Card, CardHeader, Loading, PageHeader, SandboxNote, Stat, StagePill } from "../_components/ui";

interface ActivityStats {
  stats: { weekBookings: number; medianReplySeconds: number | null; repliesCounted: number };
}

const OPEN = (stage: Stage) => stage !== "live" && stage !== "lost";

export function TodayView() {
  const [data, setData] = useState<ProspectsResponse | null>(null);
  const [activity, setActivity] = useState<ActivityStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only known once data has loaded in the browser, so the prerendered shell never holds a stale date.
  const today = data ? lagosToday() : null;

  useEffect(() => {
    api<ProspectsResponse>("/api/agency/prospects").then(setData, (e) => setError(errorText(e)));
    api<ActivityStats>("/api/agency/activity").then(setActivity, () => null);
  }, []);

  const view = useMemo(() => {
    if (!data || !today) return null;
    const open = data.prospects.filter((p) => OPEN(p.stage));
    const withDate = open.filter((p) => p.nextActionDate).sort((a, b) => (a.nextActionDate! < b.nextActionDate! ? -1 : 1));
    const due = withDate.filter((p) => p.nextActionDate! <= today);
    const soon = withDate.filter((p) => p.nextActionDate! > today && daysBetween(today, p.nextActionDate!) <= 7);
    const noAction = open.filter((p) => !p.nextActionDate);
    const leaks = open.reduce((sum, p) => sum + (data.leakTotals[p.id] ?? 0), 0);
    const audited = open.filter((p) => data.leakTotals[p.id]).length;
    const counts = STAGES.map((s) => ({ ...s, count: data.prospects.filter((p) => p.stage === s.id).length }));
    return { open, due, soon, noAction, leaks, audited, counts, max: Math.max(1, ...counts.map((c) => c.count)) };
  }, [data, today]);

  return (
    <>
      <PageHeader
        title="Today"
        sub={today ? longToday() : " "}
        actions={
          <>
            <ButtonLink href="/agency/prospects?add=1" variant="primary">
              <PlusIcon className="size-[18px]" />
              Add clinic
            </ButtonLink>
            <Button variant="quiet" onClick={signOut} className="md:hidden" aria-label="Sign out">
              <SignOutIcon className="size-[18px]" />
            </Button>
          </>
        }
      />

      {error && <Banner tone="error">{error}</Banner>}
      {!view && !error && <Loading what="today's list" />}

      {view && (
        <div className="flex flex-col gap-6">
          <SandboxNote storage={data?.storage} />

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Due today" value={view.due.length} note={`${view.soon.length} more in the next 7 days`} />
            <Stat label="Open clinics" value={view.open.length} note={`${data!.prospects.length - view.open.length} live or lost`} />
            <Stat label="Leaks found" value={view.leaks ? naira(view.leaks) : "–"} note={`a month, across ${view.audited} audited`} />
            <Stat
              label="Demo bookings"
              value={activity ? activity.stats.weekBookings : "–"}
              note={
                activity?.stats.medianReplySeconds != null
                  ? `this week, median reply ${secondsLabel(activity.stats.medianReplySeconds)}`
                  : "this week"
              }
            />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Card>
              <CardHeader title="Next actions" sub="Overdue first. Each clinic's next step comes from its stage in SOPs 5 to 7." />
              {view.due.length === 0 && view.soon.length === 0 ? (
                <p className="px-5 py-6 text-muted">Nothing due. Add clinics or set a next action on one.</p>
              ) : (
                <ul>
                  {[...view.due, ...view.soon].map((p) => {
                    const due = dueLabel(p.nextActionDate!, today!);
                    return (
                      <li key={p.id} className="border-b border-line last:border-b-0">
                        <Link
                          href={`/agency/prospects?id=${p.id}`}
                          className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-raised"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-medium">{p.name}</span>
                              <StagePill stage={p.stage} />
                            </p>
                            <p className="mt-0.5 truncate text-sm text-muted">{p.nextAction ?? "No next action written"}</p>
                          </div>
                          <span className={`shrink-0 text-sm tabular-nums ${due.overdue ? "font-medium text-danger" : "text-muted"}`}>
                            {due.text}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
              {view.noAction.length > 0 && (
                <p className="border-t border-line px-5 py-3 text-sm text-muted">
                  {view.noAction.length} open {view.noAction.length === 1 ? "clinic has" : "clinics have"} no next action.{" "}
                  <Link href="/agency/prospects" className="text-fg underline underline-offset-2">
                    Set one
                  </Link>
                </p>
              )}
            </Card>

            <Card>
              <CardHeader title="Pipeline" />
              <ul className="flex flex-col gap-3 px-5 py-4">
                {view.counts.map((s) => (
                  <li key={s.id}>
                    <Link href={`/agency/prospects?stage=${s.id}`} className="group block">
                      <span className="flex justify-between text-sm">
                        <span className="text-muted group-hover:text-fg">{s.label}</span>
                        <span className="tabular-nums">{s.count}</span>
                      </span>
                      <span className="mt-1 block h-1.5 rounded-full bg-raised">
                        <span
                          className={`block h-full rounded-full ${s.id === "live" ? "bg-accent" : s.id === "lost" ? "bg-danger/40" : "bg-field/60"}`}
                          style={{ width: `${(s.count / view.max) * 100}%` }}
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
