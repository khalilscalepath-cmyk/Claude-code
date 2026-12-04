"use client";

import QRCode from "qrcode";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { SetupStatus } from "@/lib/agency/activity";
import { api, errorText } from "../../_components/client";
import { secondsLabel, timeAgo } from "../../_components/format";
import { ExternalIcon } from "../../_components/icons";
import { Banner, Button, buttonClass, Card, CardHeader, Field, inputClass, Loading, PageHeader, Stat } from "../../_components/ui";

interface LeadRow {
  id: string;
  reference: string;
  clientId: string;
  clinic: string;
  treatment: string;
  firstName: string;
  phone: string;
  source: string;
  createdAt: string;
  responseSeconds: number | null;
}
interface MessageRow {
  id: string;
  leadId: string | null;
  direction: "in" | "out";
  channel: "whatsapp" | "sms" | "email";
  kind: string;
  body: string;
  provider: "whatsapp" | "resend" | "sandbox";
  status: string;
  error: string | null;
  createdAt: string;
}
interface Activity {
  storage: "database" | "sandbox";
  leads: LeadRow[];
  messages: MessageRow[];
  stats: { weekBookings: number; medianReplySeconds: number | null; repliesCounted: number };
  setup: SetupStatus;
  demos: { clientId: string; slug: string; name: string; path: string }[];
}

const SETUP_ROWS: { key: keyof SetupStatus; label: string; enables: string }[] = [
  { key: "database", label: "Database", enables: "Keeps clinics, audits and bookings after a redeploy. Required for a live clinic: its build stops without it" },
  { key: "whatsapp", label: "WhatsApp sending", enables: "Real confirmations instead of sandbox previews" },
  { key: "webhook", label: "WhatsApp replies", enables: "Button taps, delivery ticks and STOP from real phones" },
  { key: "email", label: "Front-desk email", enables: "The new-booking email to the clinic" },
  { key: "alertEmail", label: "Alert address", enables: "Where that email goes" },
  { key: "ipSalt", label: "IP salt", enables: "Recommended. IP_HASH_SALT, 32+ random characters: private hashing for the per-device limits" },
  { key: "sessionSecret", label: "Hub sign-in secret", enables: "Recommended. AGENCY_SESSION_SECRET, 32+ random characters" },
  { key: "deskPin", label: "Front-desk PIN", enables: "DESK_PIN: the clinic's own sign-in for /desk" },
  { key: "deskSecret", label: "Front-desk sign-in secret", enables: "Recommended. DESK_SESSION_SECRET, 32+ random characters" },
  { key: "cron", label: "Daily messages key", enables: "CRON_SECRET: lets Vercel run reminders, reviews and recalls each morning" },
];

const SIMULATE = [
  { action: "FAQ_PRICES", label: "Tap Prices" },
  { action: "FAQ_LOCATION", label: "Tap Location" },
  { action: "FAQ_CHANGE", label: "Tap Change time" },
  { action: "TEXT", label: "Type a question" },
  { action: "STOP", label: "Reply STOP" },
] as const;

function Qr({ url, label }: { url: string; label: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#191a19", light: "#ffffff" } }).then(setSvg, () => setSvg(null));
  }, [url]);
  return (
    <div role="img" aria-label={`QR code for ${label}`} className="size-40 shrink-0 rounded-lg border border-line bg-white p-2 [&_svg]:size-full">
      {svg && <span className="block size-full" dangerouslySetInnerHTML={{ __html: svg }} />}
    </div>
  );
}

const noSubscribe = () => () => {};

function statusText(m: MessageRow): string {
  if (m.provider === "sandbox") return m.direction === "in" ? "simulated" : "sandbox";
  return m.status;
}

export function DemoView() {
  const [data, setData] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const origin = useSyncExternalStore(noSubscribe, () => location.origin, () => "");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "error" | "info"; text: string } | null>(null);
  const [now, setNow] = useState(0);

  const load = useCallback(
    () =>
      api<Activity>("/api/agency/activity").then(
        (d) => {
          setData(d);
          setError(null);
          setNow(Date.now());
        },
        (e) => setError(errorText(e)),
      ),
    [],
  );

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 5000);
    return () => clearInterval(timer);
  }, [load]);

  async function simulate(leadId: string, action: (typeof SIMULATE)[number]["action"]) {
    setBusy(`${leadId}:${action}`);
    try {
      await api("/api/agency/demo/simulate", { method: "POST", body: { leadId, action } });
      await load();
    } catch (e) {
      setNote({ tone: "error", text: errorText(e) });
    }
    setBusy(null);
  }

  async function sendTest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy("book");
    setNote(null);
    try {
      const res = await api<{ lead: { reference: string }; message: { status: string; seconds: number | null; reason: string | null } | null }>(
        "/api/agency/demo/book",
        { method: "POST", body: { clientId: form.get("clientId"), name: form.get("name"), phone: form.get("phone") } },
      );
      const m = res.message;
      const text =
        m?.status === "sent" || m?.status === "sending"
          ? `Sent on WhatsApp${m.seconds != null ? ` in ${secondsLabel(m.seconds)}` : ""}. Reference ${res.lead.reference}.`
          : m?.status === "sandbox"
            ? `Recorded in the sandbox (no WhatsApp keys set). Reference ${res.lead.reference}.`
            : `Booking saved (${res.lead.reference}), but the message didn't go: ${m?.reason ?? "unknown reason"}.`;
      setNote({ tone: m?.status === "failed" || m?.status === "skipped" ? "error" : "ok", text });
      await load();
    } catch (e) {
      setNote({ tone: "error", text: errorText(e) });
    }
    setBusy(null);
  }

  async function runDaily() {
    setBusy("daily");
    try {
      const res = await api<{ summary: { sent: number; skipped: number; waiting: number; failed: number } }>("/api/agency/demo/run-daily", { method: "POST" });
      const { sent, skipped, waiting } = res.summary;
      setNote({
        tone: "ok",
        text:
          sent + skipped + waiting === 0
            ? "Nothing is due right now. Mark a visit completed on the front desk, then run this again after a minute."
            : `${sent} ${sent === 1 ? "message" : "messages"} recorded (never sent from here), ${skipped} no longer needed${waiting ? `, ${waiting} waiting` : ""}.`,
      });
      await load();
    } catch (e) {
      setNote({ tone: "error", text: errorText(e) });
    }
    setBusy(null);
  }

  async function reset() {
    const question =
      data?.storage === "database"
        ? "Clear every booking and message at the demo clinics? Clinics, audits, settings and opt-outs stay. The [DEMO DATA] front-desk patients come back the next time /desk opens."
        : "Clear all sandbox bookings and messages, and restore the [DEMO DATA] clinics?";
    if (!confirm(question)) return;
    setBusy("reset");
    try {
      const res = await api<{ storage: "database" | "sandbox"; cleared?: { leads: number; messages: number } }>("/api/agency/demo/reset", { method: "POST" });
      const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
      setNote({
        tone: "ok",
        text: res.cleared ? `Demo clinics cleared: ${plural(res.cleared.leads, "booking")} and ${plural(res.cleared.messages, "message")}` : "Sandbox cleared",
      });
      await load();
    } catch (e) {
      setNote({ tone: "error", text: errorText(e) });
    }
    setBusy(null);
  }

  return (
    <>
      <PageHeader title="Live demo" sub="SOP 7: the owner books on their own phone while you show the reply and the front-desk side." />
      {error && <Banner tone="error">{error}</Banner>}
      {!data && !error && <Loading what="the demo" />}
      {data && (
        <div className="flex flex-col gap-6">
          {note && (
            <div role="status">
              <Banner tone={note.tone}>{note.text}</Banner>
            </div>
          )}

          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            {data.demos.map((d) => (
              <Card key={d.clientId}>
                <div className="flex items-center gap-5 p-5">
                  <Qr url={`${origin}${d.path}`} label={d.name} />
                  <div className="min-w-0">
                    <p className="text-sm text-muted">Scan to book</p>
                    <p className="mt-1 font-medium">{d.name}</p>
                    <p className="mt-1 truncate text-sm text-muted">{origin.replace(/^https?:\/\//, "")}{d.path}</p>
                    <a href={d.path} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm text-fg underline underline-offset-2">
                      Open
                      <ExternalIcon className="size-4" />
                    </a>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Stat label="Bookings this week" value={data.stats.weekBookings} note="on the demo pages" />
            <Stat
              label="Median reply"
              value={data.stats.medianReplySeconds != null ? secondsLabel(data.stats.medianReplySeconds) : "–"}
              note={`from booking to confirmation, ${data.stats.repliesCounted} counted`}
            />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Card>
              <CardHeader title="Live log" sub="Refreshes every 5 seconds. Taps here are recorded, never sent." />
              {data.leads.length === 0 ? (
                <p className="px-5 py-6 text-muted">No bookings yet. Ask the owner to scan a code above and book.</p>
              ) : (
                <ul>
                  {data.leads.slice(0, 8).map((lead) => {
                    const thread = data.messages.filter((m) => m.leadId === lead.id).reverse();
                    return (
                      <li key={lead.id} className="border-b border-line px-5 py-4 last:border-b-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p>
                            <span className="font-medium">{lead.firstName}</span>
                            <span className="text-muted"> · {lead.treatment} · {lead.clinic}</span>
                          </p>
                          <p className="text-sm tabular-nums text-muted">
                            {lead.responseSeconds != null ? `replied in ${secondsLabel(lead.responseSeconds)} · ` : ""}
                            {timeAgo(lead.createdAt, now)}
                          </p>
                        </div>
                        <p className="mt-0.5 text-xs text-muted tabular-nums">
                          {lead.reference} · {lead.phone}
                          {lead.source === "agency_test" ? " · test send" : ""}
                        </p>
                        {thread.length > 0 && (
                          <ol className="mt-3 flex flex-col gap-2">
                            {thread.map((m) => (
                              <li key={m.id} className={`flex ${m.direction === "in" ? "justify-end" : ""}`}>
                                <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.direction === "in" ? "bg-accent/10" : "bg-raised"}`}>
                                  <p className="whitespace-pre-line">{m.body}</p>
                                  <p className="mt-1 text-xs text-muted">
                                    {m.channel === "email" ? "Email" : "WhatsApp"} · {statusText(m)}
                                    {m.error ? ` · ${m.error}` : ""}
                                  </p>
                                </div>
                              </li>
                            ))}
                          </ol>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                          {SIMULATE.filter((s) => s.action !== "STOP" || data.storage === "sandbox").map((s) => (
                            <Button key={s.action} size="sm" variant="quiet" className="border border-line" disabled={busy !== null} onClick={() => simulate(lead.id, s.action)}>
                              {busy === `${lead.id}:${s.action}` ? "…" : s.label}
                            </Button>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader title="Send a real test" sub="A booking for the next open slot, to your own number." />
                <form onSubmit={sendTest} className="flex flex-col gap-4 px-5 py-4">
                  <Field label="Clinic">
                    <select name="clientId" className={inputClass}>
                      {data.demos.map((d) => (
                        <option key={d.clientId} value={d.clientId}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Your name">
                    <input name="name" required className={inputClass} autoComplete="given-name" />
                  </Field>
                  <Field label="Your WhatsApp number" hint={data.setup.whatsapp ? "This sends a real WhatsApp message" : "No WhatsApp keys yet, so it stays in the sandbox"}>
                    <input name="phone" required inputMode="tel" className={inputClass} placeholder="0803 123 4567" autoComplete="tel" />
                  </Field>
                  <Button type="submit" variant="primary" disabled={busy === "book"}>
                    {busy === "book" ? "Sending…" : "Send test booking"}
                  </Button>
                </form>
              </Card>

              <Card>
                <CardHeader title="Front desk" sub="What the clinic's team sees: today's bookings, Visit completed and the five numbers for the month." />
                <div className="flex flex-col gap-3 px-5 py-4">
                  <a href="/desk" target="_blank" rel="noreferrer" className={`${buttonClass("primary")} w-full`}>
                    Open the front desk
                    <ExternalIcon className="size-4" />
                  </a>
                  <Button onClick={runDaily} disabled={busy === "daily"} className="w-full">
                    {busy === "daily" ? "Running…" : "Run the daily messages now"}
                  </Button>
                  <p className="text-xs text-muted">
                    The daily run sends reminders, review reminders and recalls each morning. Run by hand here, it records them in the sandbox only.
                  </p>
                </div>
              </Card>

              <Card>
                <CardHeader title="Setup" sub="Keys go in Vercel → Settings → Environment Variables." />
                <ul className="px-5 py-2">
                  {SETUP_ROWS.map((row) => (
                    <li key={row.key} className="flex items-start justify-between gap-4 border-b border-line py-2 last:border-b-0">
                      <span>
                        <span className="block text-sm">{row.label}</span>
                        <span className="block text-xs text-muted">{row.enables}</span>
                      </span>
                      <span className={`shrink-0 text-sm ${data.setup[row.key] ? "font-medium text-accent" : "text-muted"}`}>
                        {data.setup[row.key] ? "Set" : "Not set"}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="border-t border-line px-5 py-3 text-xs text-muted">
                  Health check for an uptime monitor:{" "}
                  <a href="/api/health" target="_blank" rel="noreferrer" className="font-medium text-fg underline underline-offset-2">
                    /api/health
                  </a>{" "}
                  (shows ok, the version and whether the database answers).
                </p>
              </Card>

              {data.storage === "sandbox" ? (
                <Card>
                  <CardHeader title="Reset the sandbox" sub="Before a call: clears bookings and messages, restores the [DEMO DATA] clinics." />
                  <div className="px-5 py-4">
                    <Button variant="danger" className="border border-danger/30" onClick={reset} disabled={busy === "reset"}>
                      Reset sandbox
                    </Button>
                  </div>
                </Card>
              ) : (
                <Card>
                  <CardHeader
                    title="Reset the demo clinics"
                    sub="Before a call: clears the demo clinics' bookings and messages. Clinics, audits, settings and opt-outs stay."
                  />
                  <div className="px-5 py-4">
                    <Button variant="danger" className="border border-danger/30" onClick={reset} disabled={busy === "reset"}>
                      Reset demo bookings
                    </Button>
                  </div>
                </Card>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
