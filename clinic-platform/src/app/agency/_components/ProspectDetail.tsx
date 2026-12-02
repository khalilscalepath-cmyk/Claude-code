"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { computeLeaks } from "@/lib/agency/leaks";
import { ABUJA_AREAS, STAGES, stageLabel, type Stage } from "@/lib/agency/types";
import { api, ApiError, errorText, type FieldErrors, type ProspectDetailResponse, type ProspectDTO } from "./client";
import { Checklists } from "./Checklists";
import { naira, shortDate } from "./format";
import { AuditIcon, BackIcon, ExternalIcon, WhatsAppIcon } from "./icons";
import { Banner, Button, ButtonLink, buttonClass, Card, CardHeader, Field, inputClass, Loading, StagePill } from "./ui";

type Draft = Record<
  | "name" | "area" | "contactName" | "contactRole" | "whatsapp" | "phone" | "instagram" | "website" | "googleRating"
  | "googleReviews" | "source" | "nextAction" | "nextActionDate" | "notes" | "setupFee" | "monthlyFee" | "lostReason",
  string
>;

function toDraft(p: ProspectDTO): Draft {
  const s = (v: string | number | null) => (v === null ? "" : String(v));
  return {
    name: p.name, area: p.area, contactName: s(p.contactName), contactRole: s(p.contactRole), whatsapp: s(p.whatsapp),
    phone: s(p.phone), instagram: s(p.instagram), website: s(p.website), googleRating: s(p.googleRating),
    googleReviews: s(p.googleReviews), source: s(p.source), nextAction: s(p.nextAction), nextActionDate: s(p.nextActionDate),
    notes: s(p.notes), setupFee: s(p.setupFee), monthlyFee: s(p.monthlyFee), lostReason: s(p.lostReason),
  };
}

function fromDraft(d: Draft) {
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/[,₦\s]/g, "")));
  return {
    ...d,
    googleRating: num(d.googleRating),
    googleReviews: num(d.googleReviews),
    setupFee: num(d.setupFee),
    monthlyFee: num(d.monthlyFee),
    nextActionDate: d.nextActionDate || null,
  };
}

const websiteHref = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);

export function ProspectDetail({ id, onChanged, onDeleted }: { id: string; onChanged: (p: ProspectDTO) => void; onDeleted: () => void }) {
  const [data, setData] = useState<ProspectDetailResponse | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api<ProspectDetailResponse>(`/api/agency/prospects/${id}`).then(
      (d) => {
        if (!live) return;
        setData(d);
        setDraft(toDraft(d.prospect));
      },
      (e) => live && setMessage({ tone: "error", text: errorText(e) }),
    );
    return () => {
      live = false;
    };
  }, [id]);

  async function patch(body: Record<string, unknown>, what: string): Promise<boolean> {
    setBusy(what);
    setMessage(null);
    setErrors({});
    try {
      const { prospect } = await api<{ prospect: ProspectDTO }>(`/api/agency/prospects/${id}`, { method: "PATCH", body });
      setData((d) => (d ? { ...d, prospect } : d));
      onChanged(prospect);
      if (what === "details") {
        setDraft(toDraft(prospect));
        setMessage({ tone: "ok", text: "Saved" });
      }
      setBusy(null);
      return true;
    } catch (e) {
      setMessage({ tone: "error", text: errorText(e) });
      if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors);
      setBusy(null);
      return false;
    }
  }

  async function tick(itemId: string, done: boolean) {
    const setTick = (on: boolean) =>
      setData((d) => {
        if (!d) return d;
        const checklist = { ...d.prospect.checklist };
        if (on) checklist[itemId] ??= new Date().toISOString();
        else delete checklist[itemId];
        return { ...d, prospect: { ...d.prospect, checklist } };
      });
    setTick(done);
    if (!(await patch({ tick: { id: itemId, done } }, itemId))) setTick(!done);
  }

  async function remove() {
    if (!data || !confirm(`Remove ${data.prospect.name} and its audit? This can't be undone.`)) return;
    setBusy("delete");
    try {
      await api(`/api/agency/prospects/${id}`, { method: "DELETE" });
      onDeleted();
    } catch (e) {
      setMessage({ tone: "error", text: errorText(e) });
      setBusy(null);
    }
  }

  if (!data || !draft) return message ? <Banner tone="error">{message.text}</Banner> : <Loading what="the clinic" />;

  const p = data.prospect;
  const leaks = data.audit ? computeLeaks(data.audit.data) : null;
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft({ ...draft, [k]: e.target.value });
  const text = (k: keyof Draft, label: string, props: React.ComponentProps<"input"> = {}) => (
    <Field label={label} error={errors[k]?.[0]}>
      <input value={draft[k]} onChange={set(k)} className={inputClass} {...props} />
    </Field>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/agency/prospects" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg md:hidden">
          <BackIcon className="size-4" />
          All clinics
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl font-medium">
              {p.name}
              {p.demo && <span className="ml-2 align-middle text-xs font-normal text-muted">[DEMO DATA]</span>}
            </h2>
            <p className="mt-1 text-muted">
              {p.type === "dental" ? "Dental" : "Med spa"} · {p.area}
              {p.contactName ? ` · ${p.contactName}${p.contactRole ? `, ${p.contactRole}` : ""}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {p.whatsapp && (
              <a href={`https://wa.me/${p.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
                <WhatsAppIcon className="size-4" />
                WhatsApp
              </a>
            )}
            {p.website && (
              <a href={websiteHref(p.website)} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
                <ExternalIcon className="size-4" />
                Website
              </a>
            )}
            {p.instagram && (
              <a href={`https://instagram.com/${p.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
                <ExternalIcon className="size-4" />
                Instagram
              </a>
            )}
          </div>
        </div>
      </div>

      <Card>
        <CardHeader title="Stage" sub={`In this stage since ${shortDate(p.stageHistory.at(-1)?.at.slice(0, 10) ?? p.createdAt.slice(0, 10))}`} />
        <div className="flex flex-col gap-4 px-5 py-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Move to</span>
            <select
              value={p.stage}
              disabled={busy === "stage"}
              onChange={(e) => patch({ stage: e.target.value as Stage }, "stage")}
              className={`${inputClass} sm:w-64`}
            >
              {STAGES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {p.stage === "lost" && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Why we lost them" className="min-w-0 flex-1">
                <input value={draft.lostReason} onChange={set("lostReason")} className={inputClass} placeholder="Price, timing, already has someone…" />
              </Field>
              <Button onClick={() => patch({ lostReason: draft.lostReason }, "lost")} disabled={busy === "lost"}>
                Save reason
              </Button>
            </div>
          )}
          <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {p.stageHistory.map((h, i) => (
              <li key={i}>
                {stageLabel(h.stage)} {shortDate(h.at.slice(0, 10))}
              </li>
            ))}
          </ol>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Leak audit"
          sub={data.audit ? `Saved ${shortDate(data.audit.updatedAt.slice(0, 10))}` : "SOP 6, steps 4 to 8"}
          actions={
            <ButtonLink href={`/agency/audit?id=${p.id}`} size="sm" variant={data.audit ? "secondary" : "primary"}>
              <AuditIcon className="size-4" />
              {data.audit ? "Open audit" : "Start audit"}
            </ButtonLink>
          }
        />
        {leaks && (
          <div className="px-5 py-4">
            <p className="text-2xl font-medium tabular-nums">
              {leaks.total ? naira(leaks.total) : "–"} <span className="text-sm font-normal text-muted">a month, estimated</span>
            </p>
            <ul className="mt-2 flex flex-col gap-1 text-sm text-muted">
              {leaks.leaks.slice(0, 4).map((l) => (
                <li key={l.id} className="flex justify-between gap-4">
                  <span>{l.title}</span>
                  <span className="tabular-nums">{l.monthly ? naira(l.monthly) : "not counted"}</span>
                </li>
              ))}
            </ul>
            <Link href={`/agency/audit/report?id=${p.id}`} className="mt-3 inline-block text-sm text-fg underline underline-offset-2">
              Client report
            </Link>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Checklists" sub="Tick as you go. Each line comes from the SOP named." />
        <Checklists ticks={p.checklist} stage={p.stage} busy={busy} onTick={tick} />
      </Card>

      <Card>
        <CardHeader title="Details" />
        <form
          className="grid gap-4 px-5 py-5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            patch(fromDraft(draft), "details");
          }}
          noValidate
        >
          <Field label="Next action" error={errors.nextAction?.[0]}>
            <input value={draft.nextAction} onChange={set("nextAction")} className={inputClass} />
          </Field>
          {text("nextActionDate", "Due", { type: "date" })}
          {text("name", "Clinic name")}
          <Field label="Area" error={errors.area?.[0]}>
            <input value={draft.area} onChange={set("area")} list="detail-areas" className={inputClass} />
            <datalist id="detail-areas">
              {ABUJA_AREAS.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </Field>
          {text("contactName", "Owner or manager")}
          {text("contactRole", "Their role")}
          {text("whatsapp", "WhatsApp", { inputMode: "tel" })}
          {text("phone", "Main phone", { inputMode: "tel" })}
          {text("instagram", "Instagram")}
          {text("website", "Website", { inputMode: "url" })}
          {text("googleRating", "Google rating", { inputMode: "decimal", placeholder: "4.6" })}
          {text("googleReviews", "Google reviews", { inputMode: "numeric" })}
          {text("source", "Found on")}
          <div />
          {text("setupFee", "Setup fee (₦)", { inputMode: "numeric" })}
          {text("monthlyFee", "Monthly fee (₦)", { inputMode: "numeric" })}
          <Field label="Notes" className="sm:col-span-2">
            <textarea value={draft.notes} onChange={set("notes")} rows={4} className={`${inputClass} h-auto py-2`} />
          </Field>
          <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
            <Button type="submit" variant="primary" disabled={busy === "details"}>
              {busy === "details" ? "Saving…" : "Save changes"}
            </Button>
            <span role="status" className={`text-sm ${message?.tone === "error" ? "text-danger" : "text-muted"}`}>
              {message?.text}
            </span>
          </div>
        </form>
      </Card>

      <div className="flex items-center justify-between gap-4">
        <StagePill stage={p.stage} />
        <Button variant="danger" size="sm" onClick={remove} disabled={busy === "delete"}>
          Remove clinic
        </Button>
      </div>
    </div>
  );
}
