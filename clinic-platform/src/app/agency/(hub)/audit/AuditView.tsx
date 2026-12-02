"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ASSUMPTION_FIELDS, computeLeaks, durationLabel, replyMinutes, whenLabel } from "@/lib/agency/leaks";
import type { AgencySettings, AuditData, YesNo } from "@/lib/agency/types";
import { api, errorText, type ProspectDetailResponse, type ProspectsResponse } from "../../_components/client";
import { fromLocalInput, naira, toLocalInput } from "../../_components/format";
import { CopyIcon } from "../../_components/icons";
import { NumInput } from "../../_components/NumInput";
import { Banner, Button, ButtonLink, Card, CardHeader, Field, inputClass, Loading, PageHeader, Segmented, StagePill } from "../../_components/ui";

const CHECKS: { key: keyof AuditData["checks"]; label: string }[] = [
  { key: "onlineBooking", label: "Can a patient book a visit from the website?" },
  { key: "instantConfirmation", label: "Is a booking request confirmed straight away?" },
  { key: "mobileSite", label: "Is the website easy to use on a phone?" },
  { key: "reviewRequests", label: "Are patients asked for a Google review after a visit?" },
  { key: "reviewsAnswered", label: "Do they answer their Google reviews?" },
  { key: "recall", label: "Are past patients reminded when a check-up or treatment is due?" },
];
const YES_NO = [
  { id: "yes" as const, label: "Yes" },
  { id: "no" as const, label: "No" },
  { id: "unknown" as const, label: "Not sure" },
];
const ENQUIRY = {
  dental: "Hi, how much is a check-up and cleaning? When is the earliest I can come in?",
  medspa: "Hi, how much is a facial? When is your next free slot this week?",
};

export function AuditView() {
  const id = useSearchParams().get("id");
  return id ? <AuditForm key={id} id={id} /> : <ChooseClinic />;
}

function ChooseClinic() {
  const [data, setData] = useState<ProspectsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<ProspectsResponse>("/api/agency/prospects").then(setData, (e) => setError(errorText(e)));
  }, []);
  const rows = data?.prospects.filter((p) => p.stage !== "lost" && p.stage !== "live") ?? [];
  const rank = (stage: string) => ({ new: 0, audited: 1, audit_sent: 2 })[stage] ?? 3;
  rows.sort((a, b) => rank(a.stage) - rank(b.stage));

  return (
    <>
      <PageHeader title="Leak audit" sub="SOP 6: test how a clinic answers new patients, then show them what it costs." />
      {error && <Banner tone="error">{error}</Banner>}
      {!data && !error && <Loading what="clinics" />}
      {data && (
        <ul className="overflow-hidden rounded-xl border border-line bg-card">
          {rows.length === 0 && (
            <li className="px-5 py-6 text-muted">
              No open clinics. <Link href="/agency/prospects?add=1" className="text-fg underline underline-offset-2">Add one first</Link>.
            </li>
          )}
          {rows.map((p) => (
            <li key={p.id} className="border-b border-line last:border-b-0">
              <Link href={`/agency/audit?id=${p.id}`} className="flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-raised">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="text-sm text-muted">
                    {p.type === "dental" ? "Dental" : "Med spa"} · {p.area}
                    {data.leakTotals[p.id] ? ` · ${naira(data.leakTotals[p.id])} a month found` : ""}
                  </span>
                </span>
                <StagePill stage={p.stage} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function AuditForm({ id }: { id: string }) {
  const [detail, setDetail] = useState<ProspectDetailResponse | null>(null);
  const [audit, setAudit] = useState<AuditData | null>(null);
  const [placeholders, setPlaceholders] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    api<ProspectDetailResponse>(`/api/agency/prospects/${id}`).then(
      (d) => {
        setNow(Date.now());
        setDetail(d);
        const a = structuredClone(d.audit?.data ?? d.blankAudit);
        if (!d.audit) {
          a.google.rating ??= d.prospect.googleRating;
          a.google.reviews ??= d.prospect.googleReviews;
          a.google.competitors = [0, 1, 2].map(() => ({ name: "", rating: null, reviews: null }));
        }
        setAudit(a);
      },
      (e) => setMessage({ tone: "error", text: errorText(e) }),
    );
    api<{ placeholders: boolean }>("/api/agency/settings").then((s) => setPlaceholders(s.placeholders), () => null);
  }, [id]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    addEventListener("beforeunload", warn);
    return () => {
      clearInterval(timer);
      removeEventListener("beforeunload", warn);
    };
  }, [dirty]);

  const result = useMemo(() => (audit ? computeLeaks(audit) : null), [audit]);

  if (!detail || !audit || !result) return message ? <Banner tone="error">{message.text}</Banner> : <Loading what="the audit" />;
  const p = detail.prospect;

  function update(fn: (a: AuditData) => void) {
    setAudit((current) => {
      const next = structuredClone(current!);
      fn(next);
      return next;
    });
    setDirty(true);
    setMessage(null);
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const clean = structuredClone(audit!);
      clean.google.competitors = clean.google.competitors.filter((c) => c.name.trim() || c.reviews !== null || c.rating !== null);
      const res = await api<{ prospect: ProspectDetailResponse["prospect"]; audit: { data: AuditData; updatedAt: string } }>(`/api/agency/audits/${id}`, {
        method: "PUT",
        body: clean,
      });
      const moved = res.prospect.stage !== p.stage;
      setDetail({ ...detail!, prospect: res.prospect, audit: res.audit });
      setDirty(false);
      setMessage({ tone: "ok", text: moved ? "Saved. The clinic moved to Audited." : "Saved" });
    } catch (e) {
      setMessage({ tone: "error", text: errorText(e) });
    }
    setSaving(false);
  }

  async function useAsDefault() {
    try {
      const { settings } = await api<{ settings: AgencySettings }>("/api/agency/settings");
      settings.assumptions[p.type] = audit!.assumptions;
      await api("/api/agency/settings", { method: "PUT", body: settings });
      setPlaceholders(false);
      setMessage({ tone: "ok", text: `New ${p.type === "dental" ? "dental" : "med spa"} audits will start with these numbers` });
    } catch (e) {
      setMessage({ tone: "error", text: errorText(e) });
    }
  }

  const wa = audit.whatsapp;
  const waited = wa.sentAt && !wa.repliedAt && !wa.noReply ? (now - Date.parse(wa.sentAt)) / 60_000 : null;
  const replied = replyMinutes(audit);

  const findings = (
    <Card>
      <CardHeader title="Findings" sub="Updates as you fill the audit in" />
      <div className="px-5 py-4">
        <p className="text-sm text-muted">Estimated, a month</p>
        <p className="text-3xl font-medium tabular-nums">{result.total ? naira(result.total) : "–"}</p>
        {result.leaks.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No leaks found yet.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {result.leaks.map((l) => (
              <li key={l.id} className="flex justify-between gap-4 border-t border-line pt-2">
                <span>{l.title}</span>
                <span className="shrink-0 tabular-nums text-muted">{l.monthly ? naira(l.monthly) : "not counted"}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-line px-5 py-4">
        <Button variant="primary" onClick={save} disabled={saving}>
          {saving ? "Saving…" : dirty || !detail.audit ? "Save audit" : "Saved"}
        </Button>
        {detail.audit && !dirty ? (
          <ButtonLink href={`/agency/audit/report?id=${id}`}>Client report</ButtonLink>
        ) : (
          <p className="text-center text-xs text-muted">Save to open the client report</p>
        )}
        <p role="status" className={`min-h-5 text-center text-sm ${message?.tone === "error" ? "text-danger" : "text-muted"}`}>
          {message?.text}
        </p>
      </div>
    </Card>
  );

  return (
    <>
      <PageHeader
        title={p.name}
        sub={
          <>
            Leak audit · {p.type === "dental" ? "Dental" : "Med spa"} · {p.area} ·{" "}
            <Link href={`/agency/prospects?id=${p.id}`} className="text-fg underline underline-offset-2">
              Clinic details
            </Link>
          </>
        }
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="1. WhatsApp enquiry" sub="SOP 6, step 4. From a number they don't know, as a new patient." />
            <div className="flex flex-col gap-4 px-5 py-4">
              <div className="flex items-start gap-3 rounded-lg bg-raised px-4 py-3 text-sm">
                <p className="flex-1">{ENQUIRY[p.type]}</p>
                <Button size="sm" variant="quiet" onClick={() => navigator.clipboard?.writeText(ENQUIRY[p.type])} aria-label="Copy the message">
                  <CopyIcon className="size-4" />
                </Button>
              </div>
              {!wa.sentAt ? (
                <div>
                  <Button variant="primary" onClick={() => update((a) => void (a.whatsapp.sentAt = new Date().toISOString()))}>
                    I sent it now
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-sm">
                    Sent {whenLabel(wa.sentAt)}.{" "}
                    {wa.noReply ? (
                      <span className="font-medium text-danger">No reply within 24 hours.</span>
                    ) : replied !== null ? (
                      <span className={`font-medium ${replied > 5 ? "text-danger" : "text-accent"}`}>They replied after {durationLabel(replied)}.</span>
                    ) : (
                      <span className="text-muted">Waiting {durationLabel(waited ?? 0)} so far.</span>
                    )}
                  </p>
                  {!wa.repliedAt && !wa.noReply && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="primary" onClick={() => update((a) => void (a.whatsapp.repliedAt = new Date().toISOString()))}>
                        They replied now
                      </Button>
                      <Button onClick={() => update((a) => void (a.whatsapp.noReply = true))}>No reply after 24 hours</Button>
                    </div>
                  )}
                  <details className="text-sm">
                    <summary className="cursor-pointer text-muted hover:text-fg">Change the times</summary>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <Field label="Sent">
                        <input
                          type="datetime-local"
                          value={toLocalInput(wa.sentAt)}
                          onChange={(e) => update((a) => void (a.whatsapp.sentAt = fromLocalInput(e.target.value)))}
                          className={inputClass}
                        />
                      </Field>
                      <Field label="They replied">
                        <input
                          type="datetime-local"
                          value={toLocalInput(wa.repliedAt)}
                          onChange={(e) =>
                            update((a) => {
                              a.whatsapp.repliedAt = fromLocalInput(e.target.value);
                              if (a.whatsapp.repliedAt) a.whatsapp.noReply = false;
                            })
                          }
                          className={inputClass}
                        />
                      </Field>
                    </div>
                    <Button
                      size="sm"
                      variant="quiet"
                      className="mt-2"
                      onClick={() => update((a) => void (a.whatsapp = { sentAt: null, repliedAt: null, noReply: false }))}
                    >
                      Clear the WhatsApp test
                    </Button>
                  </details>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="2. Phone calls" sub="SOP 6, step 5. One call in opening hours, one after closing." />
            <div className="flex flex-col gap-5 px-5 py-4">
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">In opening hours</span>
                <div className="flex flex-wrap items-center gap-3">
                  <Segmented
                    label="In opening hours"
                    value={audit.callInHours.result}
                    onChange={(v) => update((a) => void (a.callInHours.result = v))}
                    options={[
                      { id: "answered", label: "Answered" },
                      { id: "missed", label: "Missed" },
                      { id: "called_back", label: "Called back" },
                    ]}
                  />
                  {audit.callInHours.result === "called_back" && (
                    <NumInput
                      label="Called back after, minutes"
                      value={audit.callInHours.callbackMinutes}
                      onChange={(v) => update((a) => void (a.callInHours.callbackMinutes = v === null ? null : Math.round(v)))}
                      suffix="min"
                      className="w-32"
                    />
                  )}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">After closing</span>
                <Segmented
                  label="After closing"
                  value={audit.callAfterHours}
                  onChange={(v) => update((a) => void (a.callAfterHours = v))}
                  options={[
                    { id: "answered", label: "Answered or a message" },
                    { id: "missed", label: "Missed" },
                  ]}
                />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="3. Website and follow-up" sub="SOP 6, step 6. From their website, Instagram and the enquiry." />
            <ul>
              {CHECKS.map((c) => (
                <li key={c.key} className="flex flex-col gap-2 border-b border-line px-5 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm">{c.label}</span>
                  <Segmented<YesNo> label={c.label} size="sm" value={audit.checks[c.key]} onChange={(v) => update((a) => void (a.checks[c.key] = v))} options={YES_NO} />
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="4. Google reviews" sub="SOP 6, step 7. Theirs and the 3 nearest clinics of the same type." />
            <div className="overflow-x-auto px-5 py-4">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="text-muted">
                  <tr>
                    <th className="pb-2 font-normal">Clinic</th>
                    <th className="w-28 pb-2 font-normal">Rating</th>
                    <th className="w-28 pb-2 font-normal">Reviews</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-1 pr-2 font-medium">{p.name}</td>
                    <td className="py-1 pr-2">
                      <NumInput label="Their rating" decimals={1} value={audit.google.rating} onChange={(v) => update((a) => void (a.google.rating = v))} placeholder="4.5" />
                    </td>
                    <td className="py-1">
                      <NumInput label="Their reviews" value={audit.google.reviews} onChange={(v) => update((a) => void (a.google.reviews = v === null ? null : Math.round(v)))} />
                    </td>
                  </tr>
                  {audit.google.competitors.map((c, i) => (
                    <tr key={i}>
                      <td className="py-1 pr-2">
                        <input
                          aria-label={`Nearby clinic ${i + 1}`}
                          value={c.name}
                          placeholder={`Nearby clinic ${i + 1}`}
                          onChange={(e) => update((a) => void (a.google.competitors[i].name = e.target.value))}
                          className={inputClass}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <NumInput label={`Nearby clinic ${i + 1} rating`} decimals={1} value={c.rating} onChange={(v) => update((a) => void (a.google.competitors[i].rating = v))} />
                      </td>
                      <td className="py-1">
                        <NumInput
                          label={`Nearby clinic ${i + 1} reviews`}
                          value={c.reviews}
                          onChange={(v) => update((a) => void (a.google.competitors[i].reviews = v === null ? null : Math.round(v)))}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {audit.google.competitors.length < 5 && (
                <Button size="sm" variant="quiet" className="mt-2" onClick={() => update((a) => void a.google.competitors.push({ name: "", rating: null, reviews: null }))}>
                  Add a nearby clinic
                </Button>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="5. Numbers behind the ₦ estimate"
              sub="SOP 6, step 8. Use the clinic's own numbers when you have them. Every figure in the report shows these."
              actions={<Button size="sm" onClick={useAsDefault}>Use as default</Button>}
            />
            {placeholders && (
              <div className="px-5 pt-4">
                <Banner tone="warn">These start as [DEMO DATA] placeholders, not market data. Set your own and save them as the default.</Banner>
              </div>
            )}
            <ul className="px-5 py-2">
              {ASSUMPTION_FIELDS.map((f) => (
                <li key={f.key} className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm">{f.label}</span>
                  <NumInput
                    label={f.label}
                    className="w-full sm:w-40"
                    value={audit.assumptions[f.key]}
                    scale={f.kind === "share" ? 100 : 1}
                    suffix={f.kind === "share" ? "%" : f.kind === "naira" ? "₦" : undefined}
                    onChange={(v) => update((a) => void (a.assumptions[f.key] = v ?? 0))}
                  />
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Notes" sub="Anything that didn't fit above. Not shown in the client report." />
            <div className="px-5 py-4">
              <textarea
                aria-label="Notes"
                value={audit.notes}
                rows={4}
                onChange={(e) => update((a) => void (a.notes = e.target.value))}
                className={`${inputClass} h-auto py-2`}
              />
            </div>
          </Card>
        </div>

        <aside className="lg:sticky lg:top-8 lg:self-start">{findings}</aside>
      </div>
    </>
  );
}
