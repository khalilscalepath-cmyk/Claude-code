"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { STAGES, type Stage } from "@/lib/agency/types";
import { AddClinic } from "../../_components/AddClinic";
import { api, errorText, type ProspectDTO, type ProspectsResponse } from "../../_components/client";
import { dueLabel, lagosToday, naira } from "../../_components/format";
import { DownloadIcon, PlusIcon } from "../../_components/icons";
import { ProspectDetail } from "../../_components/ProspectDetail";
import { Banner, buttonClass, ButtonLink, inputClass, Loading, PageHeader, SandboxNote, StagePill } from "../../_components/ui";

type StageFilter = "open" | "all" | Stage;

export function ProspectsView() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id");
  const adding = params.get("add") === "1";
  const [data, setData] = useState<ProspectsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState<StageFilter>((params.get("stage") as StageFilter) || "open");

  const load = useCallback(() => api<ProspectsResponse>("/api/agency/prospects").then(setData, (e) => setError(errorText(e))), []);
  useEffect(() => {
    load();
  }, [load]);
  const today = data ? lagosToday() : "";

  const rows = useMemo(() => {
    if (!data) return [];
    const term = q.trim().toLowerCase();
    return data.prospects.filter((p) => {
      if (stage === "open" && (p.stage === "live" || p.stage === "lost")) return false;
      if (stage !== "open" && stage !== "all" && p.stage !== stage) return false;
      return !term || `${p.name} ${p.area} ${p.contactName ?? ""}`.toLowerCase().includes(term);
    });
  }, [data, q, stage]);

  const replace = (p: ProspectDTO) =>
    setData((d) => (d ? { ...d, prospects: d.prospects.map((x) => (x.id === p.id ? p : x)) } : d));
  const showSide = Boolean(id) || adding;

  return (
    <>
      <PageHeader
        title="Clinics"
        sub="Every clinic from first find to live. SOPs 5 to 7."
        actions={
          <>
            <a href="/api/agency/prospects/export" className={buttonClass("secondary")} download>
              <DownloadIcon className="size-[18px]" />
              CSV
            </a>
            <ButtonLink href="/agency/prospects?add=1" variant="primary">
              <PlusIcon className="size-[18px]" />
              Add clinic
            </ButtonLink>
          </>
        }
      />
      {error && <Banner tone="error">{error}</Banner>}
      {notice && (
        <div className="mb-4">
          <Banner tone="ok">{notice}</Banner>
        </div>
      )}
      {!data && !error && <Loading what="clinics" />}
      {data && (
        <div className="flex flex-col gap-4">
          <SandboxNote storage={data.storage} />
          <div className={`grid grid-cols-[minmax(0,1fr)] gap-6 ${showSide ? "md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]" : ""}`}>
            <div className={showSide ? "hidden md:block" : ""}>
              <div className="mb-3 flex flex-wrap gap-2">
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search"
                  aria-label="Search clinics"
                  className={`${inputClass} min-w-0 flex-1`}
                />
                <select value={stage} onChange={(e) => setStage(e.target.value as StageFilter)} aria-label="Stage" className={`${inputClass} w-auto`}>
                  <option value="open">Open</option>
                  <option value="all">All</option>
                  {STAGES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mb-2 text-sm text-muted">
                {rows.length} {rows.length === 1 ? "clinic" : "clinics"}
              </p>
              <ul className="overflow-hidden rounded-xl border border-line bg-card">
                {rows.length === 0 && <li className="px-4 py-6 text-muted">No clinics here yet.</li>}
                {rows.map((p) => {
                  const due = p.nextActionDate && today ? dueLabel(p.nextActionDate, today) : null;
                  const total = data.leakTotals[p.id];
                  return (
                    <li key={p.id} className="border-b border-line last:border-b-0">
                      <Link
                        href={`/agency/prospects?id=${p.id}`}
                        aria-current={p.id === id ? "true" : undefined}
                        className={`block px-4 py-3 transition-colors hover:bg-raised ${p.id === id ? "bg-raised shadow-[inset_2px_0_0_var(--accent)]" : ""}`}
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="truncate font-medium">{p.name}</span>
                          <StagePill stage={p.stage} />
                        </span>
                        <span className="mt-1 flex justify-between gap-3 text-sm text-muted">
                          <span className="truncate">
                            {p.type === "dental" ? "Dental" : "Med spa"} · {p.area}
                            {total ? ` · ${naira(total)}/mo` : ""}
                          </span>
                          {due && <span className={`shrink-0 tabular-nums ${due.overdue ? "text-danger" : ""}`}>{due.text}</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            {showSide && (
              <div className="min-w-0">
                {adding && !id ? (
                  <AddClinic
                    onCreated={(p) => {
                      setData((d) => (d ? { ...d, prospects: [p, ...d.prospects] } : d));
                      setNotice(null);
                      router.push(`/agency/prospects?id=${p.id}`);
                    }}
                    onCreatedMany={(count) => {
                      setNotice(`${count} ${count === 1 ? "clinic" : "clinics"} added`);
                      load();
                      router.push("/agency/prospects");
                    }}
                  />
                ) : id ? (
                  <ProspectDetail
                    key={id}
                    id={id}
                    onChanged={replace}
                    onDeleted={() => {
                      setNotice("Clinic removed");
                      load();
                      router.push("/agency/prospects");
                    }}
                  />
                ) : null}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
