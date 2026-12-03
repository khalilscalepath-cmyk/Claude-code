"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { AddVisitSheet, type NewVisitInput } from "./_components/AddVisitSheet";
import { PlusIcon } from "./_components/icons";
import { Row } from "./_components/Row";
import { Sheet } from "./_components/Sheet";
import { TimeSheet } from "./_components/TimeSheet";
import { quietButton, type DeskMetrics, type DeskRow, type OverviewResponse, type RowAction } from "./_components/types";

const REFRESH_MS = 30_000;
/** Matches the server: the thank-you goes 62 s after Visit completed. Refresh a little after. */
const AFTER_SEND_MS = 66_000;

type SheetState = { kind: "time"; mode: "confirm" | "change"; row: DeskRow } | { kind: "add" } | { kind: "cancel"; row: DeskRow } | null;

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

function replyText(seconds: number | null): string {
  if (seconds === null) return "–";
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

function bookingsNote(m: DeskMetrics): string {
  const diff = m.bookings.value - m.bookings.previous;
  if (diff > 0) return `${diff} more than the same days in ${m.previousLabel}`;
  if (diff < 0) return `${-diff} fewer than the same days in ${m.previousLabel}`;
  return `Level with the same days in ${m.previousLabel}`;
}

function Numbers({ metrics }: { metrics: DeskMetrics }) {
  const items = [
    { label: "Bookings this month", value: String(metrics.bookings.value), note: bookingsNote(metrics) },
    { label: "Reply speed", value: replyText(metrics.replySeconds), note: metrics.replySeconds === null ? "No requests yet this month" : "Typical, this month" },
    { label: "Confirmed appointments", value: String(metrics.confirmed.value), note: `${metrics.confirmed.today} today` },
    { label: "Past patients recalled", value: String(metrics.recalled.value), note: `${metrics.recalled.bookedAgain} booked again` },
    { label: "Review requests sent", value: String(metrics.reviews.value), note: `${metrics.reviews.opened} opened the link` },
  ];
  return (
    <section aria-labelledby="numbers-title">
      <h2 id="numbers-title" className="text-sm text-muted">
        {metrics.monthLabel} so far
      </h2>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-6 lg:grid-cols-5">
        {items.map((item, i) => (
          <div
            key={item.label}
            className={`rounded-xl border border-line bg-card px-4 py-4 sm:px-5 lg:col-span-1 ${i === 0 ? "col-span-2" : ""} ${i < 3 ? "sm:col-span-2" : "sm:col-span-3"}`}
          >
            <p className="text-sm text-muted">{item.label}</p>
            <p className="mt-1 text-3xl font-medium tabular-nums">{item.value}</p>
            <p className="mt-1 text-xs text-muted">{item.note}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Section({ title, sub, rows, empty, children }: { title: string; sub?: string; rows: DeskRow[]; empty: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-line bg-card">
      <div className="flex items-baseline justify-between gap-4 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-base font-medium">{title}</h2>
        <p className="text-sm text-muted tabular-nums">{sub ?? (rows.length ? rows.length : "")}</p>
      </div>
      {rows.length ? <ul className="@container divide-y divide-line">{children}</ul> : <p className="px-4 py-6 text-sm text-muted sm:px-5">{empty}</p>}
    </section>
  );
}

type Loaded = { kind: "ok"; body: OverviewResponse } | { kind: "error"; error: string } | { kind: "signed_out" };

async function fetchOverview(clientId: string | null): Promise<Loaded> {
  try {
    const qs = clientId ? `?clientId=${encodeURIComponent(clientId)}` : "";
    const res = await fetch(`/api/desk/overview${qs}`, { cache: "no-store" });
    if (res.status === 401) return { kind: "signed_out" };
    const body = (await res.json().catch(() => null)) as OverviewResponse | { ok: false; error?: string } | null;
    if (!res.ok || !body || !body.ok) return { kind: "error", error: (body && "error" in body && body.error) || "Couldn't load the bookings. Check your connection." };
    return { kind: "ok", body };
  } catch {
    return { kind: "error", error: "No connection. The list will refresh when you're back online." };
  }
}

export function DeskView() {
  const clientId = useSearchParams().get("clientId");
  // A fresh screen per clinic, so switching demo clinics starts clean.
  return <DeskScreen key={clientId ?? "default"} clientId={clientId} />;
}

function DeskScreen({ clientId }: { clientId: string | null }) {
  const router = useRouter();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  const apply = useCallback((result: Loaded) => {
    if (result.kind === "signed_out") {
      location.reload(); // the page itself redirects to the right sign-in
      return;
    }
    if (result.kind === "error") {
      setLoadError(result.error);
      return;
    }
    const body = result.body;
    setOffset(new Date(body.now).getTime() - Date.now());
    setData(body);
    setLoadError(null);
    // "New" = a request that arrived since this screen opened (or in the last 15 minutes).
    const requests = body.feed.today.filter((r) => r.isRequest);
    const serverNow = new Date(body.now).getTime();
    if (!seen.current) {
      seen.current = new Set(requests.map((r) => r.id));
      setFresh(new Set(requests.filter((r) => serverNow - new Date(r.createdAt).getTime() < 15 * 60_000).map((r) => r.id)));
    } else {
      const arrived = requests.filter((r) => !seen.current!.has(r.id)).map((r) => r.id);
      arrived.forEach((id) => seen.current!.add(id));
      if (arrived.length) setFresh((prev) => new Set([...prev, ...arrived]));
    }
  }, []);
  const load = useCallback(() => fetchOverview(clientId).then(apply), [clientId, apply]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const undoOpen = Boolean(data && [...data.feed.today, ...data.feed.recent].some((r) => r.undoUntil));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), undoOpen ? 1000 : 20_000);
    return () => clearInterval(timer);
  }, [undoOpen]);

  const openRequests = data?.feed.today.filter((r) => r.isRequest).length ?? 0;
  useEffect(() => {
    document.title = `${openRequests ? `(${openRequests}) ` : ""}Front desk`;
  }, [openRequests]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function post(
    url: string,
    body: Record<string, unknown>,
  ): Promise<{ ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string[]>; conflict?: boolean }> {
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, clientId: data?.clinic.id }) });
      if (res.status === 401) {
        location.reload();
        return { ok: false, error: "Sign in again" };
      }
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; fieldErrors?: Record<string, string[]>; conflict?: boolean } | null;
      if (res.ok && json?.ok) return { ok: true };
      return { ok: false, error: json?.error ?? "Couldn't save that. Try again.", fieldErrors: json?.fieldErrors, conflict: json?.conflict === true };
    } catch {
      return { ok: false, error: "No connection. Check your internet and try again." };
    }
  }

  async function act(row: DeskRow, action: RowAction, slot?: { date: string; minutes: number }) {
    setBusyId(row.id);
    const result = await post(`/api/desk/bookings/${row.id}`, { action: action === "book_again" ? "change" : action, seen: row.version, ...slot });
    setBusyId(null);
    if (!result.ok && result.conflict) {
      // Another phone or tablet got there first: close the sheet and show the booking as it is now.
      setSheet(null);
      setSheetError(null);
      setNotice({ text: result.error, tone: "error" });
      await load();
      return;
    }
    if (!result.ok) {
      if (slot) setSheetError(result.error);
      else setNotice({ text: result.error, tone: "error" });
      return;
    }
    setSheet(null);
    setSheetError(null);
    const name = first(row.name);
    const messages: Partial<Record<RowAction, string>> = {
      confirm: row.consent ? `Confirmed. ${name} gets the booked message on WhatsApp now.` : `Confirmed. Call ${name} to let them know.`,
      change: row.consent ? `Time changed. ${name} gets the new time on WhatsApp.` : `Time changed. Call ${name} to let them know.`,
      book_again: row.consent ? `Booked again. ${name} gets the new time on WhatsApp.` : `Booked again. Call ${name} to let them know.`,
      complete: row.consent ? `Visit completed. The thank-you goes to ${name} in a minute.` : "Visit completed.",
      no_show: row.consent ? `Marked as missed. ${name} gets a message with two new days in a minute.` : "Marked as missed.",
      undo: "Undone. Nothing was sent.",
      cancel: row.isRequest ? "Request cancelled." : "Booking cancelled. Nothing more is sent.",
    };
    setNotice({ text: messages[action] ?? "Saved.", tone: "ok" });
    await load();
    if (action === "complete" || action === "no_show") setTimeout(() => void load(), AFTER_SEND_MS);
  }

  function onAction(row: DeskRow, action: RowAction) {
    setSheetError(null);
    if (action === "confirm") setSheet({ kind: "time", mode: "confirm", row });
    else if (action === "change" || action === "book_again") setSheet({ kind: "time", mode: "change", row });
    else if (action === "cancel") setSheet({ kind: "cancel", row });
    else void act(row, action);
  }

  async function addVisit(input: NewVisitInput) {
    setBusyId("add");
    setFieldErrors({});
    const result = await post("/api/desk/bookings", { ...input });
    setBusyId(null);
    if (!result.ok) {
      setSheetError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
      return;
    }
    setSheet(null);
    setSheetError(null);
    setNotice({ text: input.consent ? `Visit added for ${first(input.name)}.` : `Visit added for ${first(input.name)}. No messages, as they didn't agree to them.`, tone: "ok" });
    await load();
  }

  async function signOut() {
    await fetch("/api/desk/session", { method: "DELETE" }).catch(() => null);
    location.replace("/desk/login");
  }

  const clock = now + offset;
  const style = (data?.clinic.theme ?? undefined) as CSSProperties | undefined;
  const feed = data?.feed;
  const rows = (list: DeskRow[], showDay: boolean) =>
    list.map((r) => <Row key={r.id} row={r} isNew={fresh.has(r.id) && r.isRequest} showDay={showDay} now={clock} busy={busyId === r.id} onAction={onAction} />);
  const upcomingSub = feed?.upcoming.length ? `${feed.upcoming.length} in the next 30 days` : "";

  return (
    <div style={style} className="flex min-h-dvh flex-col bg-canvas text-fg">
      <header className="bg-frame text-frame-fg">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 sm:px-8">
          <div className="min-w-0">
            <p className="font-medium">{data?.clinic.name ?? "Front desk"}</p>
            <p className="text-sm text-frame-muted">
              Front desk{data ? ` · ${data.todayLabel}` : ""}
              {data?.clinic.demo && <span className="ml-2 rounded-md border border-white/15 px-2 py-px text-[0.6875rem] font-medium">[DEMO DATA]</span>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data && data.clinics.length > 1 && (
              <div role="group" aria-label="Clinic" className="inline-flex rounded-lg border border-white/15 p-0.5">
                {data.clinics.map((c) => {
                  const on = c.id === data.clinic.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => router.replace(`/desk?clientId=${encodeURIComponent(c.id)}`)}
                      className={`h-9 rounded-md px-3 text-sm font-medium transition-colors ${on ? "bg-white/15 text-frame-fg" : "text-frame-muted hover:text-frame-fg"}`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              disabled={!data}
              onClick={() => {
                setSheetError(null);
                setFieldErrors({});
                setSheet({ kind: "add" });
              }}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/20 px-4 font-medium text-frame-fg transition-colors hover:bg-white/10 disabled:opacity-50"
            >
              <PlusIcon className="size-[18px]" />
              Add a visit
            </button>
            {data?.signIn === "pin" && (
              <button type="button" onClick={signOut} className="h-11 rounded-lg px-3 text-sm font-medium text-frame-muted transition-colors hover:text-frame-fg">
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-6 px-4 py-6 sm:px-8">
        {data?.clinic.demo && (
          <p className="text-sm text-muted">
            [DEMO DATA] Made-up patients for the demo. Messages to them are recorded on this screen, never sent.
          </p>
        )}
        {loadError && (
          <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
            {loadError}
          </p>
        )}
        {!data ? (
          !loadError && <p className="py-12 text-sm text-muted">Loading bookings…</p>
        ) : (
          <>
            <Numbers metrics={data.metrics} />
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Section title="Today" rows={feed!.today} empty="Nothing waiting. New requests from the booking page show up here.">
                {rows(feed!.today, false)}
              </Section>
              <div className="flex flex-col gap-6">
                <Section title="Coming up" sub={upcomingSub} rows={feed!.upcoming} empty="No confirmed visits in the next 30 days.">
                  {rows(feed!.upcoming, true)}
                </Section>
                <Section title="Recent" sub="Last 7 days" rows={feed!.recent} empty="Nothing in the last 7 days.">
                  {rows(feed!.recent, true)}
                </Section>
              </div>
            </div>
          </>
        )}
      </main>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {notice && (
          <p className={`pointer-events-auto max-w-lg rounded-xl px-4 py-3 text-sm shadow-[0_8px_24px_rgba(0,0,0,0.18)] ${notice.tone === "error" ? "bg-danger text-white" : "bg-frame text-frame-fg"}`}>
            {notice.text}
          </p>
        )}
      </div>

      {data && sheet?.kind === "time" && (
        <TimeSheet
          mode={sheet.mode}
          row={sheet.row}
          clinic={data.clinic}
          days={data.days}
          today={data.today}
          busy={busyId === sheet.row.id}
          error={sheetError}
          onSubmit={(date, minutes) => void act(sheet.row, sheet.mode === "confirm" ? "confirm" : sheet.row.status === "no_show" ? "book_again" : "change", { date, minutes })}
          onClose={() => setSheet(null)}
        />
      )}
      {data && sheet?.kind === "add" && (
        <AddVisitSheet
          clinic={data.clinic}
          days={data.days}
          today={data.today}
          busy={busyId === "add"}
          error={sheetError}
          fieldErrors={fieldErrors}
          onSubmit={(input) => void addVisit(input)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === "cancel" && (
        <Sheet
          title={sheet.row.isRequest ? `Cancel ${first(sheet.row.name)}'s request?` : `Cancel ${first(sheet.row.name)}'s booking?`}
          sub={sheet.row.isRequest ? "Use this when they no longer want a visit." : "Nothing more is sent to them about this visit."}
          onClose={() => setSheet(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSheet(null)} className={quietButton}>
                Keep it
              </button>
              <button
                type="button"
                disabled={busyId === sheet.row.id}
                onClick={() => void act(sheet.row, "cancel")}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-danger px-4 font-medium text-white transition-colors hover:bg-danger/90 disabled:opacity-50"
              >
                {sheet.row.isRequest ? "Cancel request" : "Cancel booking"}
              </button>
            </div>
          }
        >
          <p className="text-sm">
            {sheet.row.name} · {sheet.row.treatment}
            {sheet.row.appointment ? ` · ${sheet.row.appointment.day}, ${sheet.row.appointment.time}` : ` · asked for ${sheet.row.requested}`}
          </p>
        </Sheet>
      )}
    </div>
  );
}
