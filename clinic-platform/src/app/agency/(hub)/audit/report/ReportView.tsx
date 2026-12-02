"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuditReport } from "@/components/audit/AuditReport";
import { reportText } from "@/lib/agency/leaks";
import { api, errorText, type ProspectDetailResponse, type ProspectDTO } from "../../../_components/client";
import { addDaysTo, lagosToday } from "../../../_components/format";
import { BackIcon, CopyIcon, PrintIcon, WhatsAppIcon } from "../../../_components/icons";
import { Banner, Button, ButtonLink, buttonClass, Loading } from "../../../_components/ui";

export function ReportView() {
  const id = useSearchParams().get("id");
  const [data, setData] = useState<ProspectDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api<ProspectDetailResponse>(`/api/agency/prospects/${id}`).then(setData, (e) => setError(errorText(e)));
  }, [id]);

  if (!id) return <Banner tone="error">Choose a clinic from the audit list first.</Banner>;
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Loading what="the report" />;
  const p = data.prospect;
  if (!data.audit) {
    return (
      <Banner tone="warn">
        There&apos;s no saved audit for {p.name} yet.{" "}
        <a href={`/agency/audit?id=${p.id}`} className="underline underline-offset-2">
          Start the audit
        </a>
      </Banner>
    );
  }
  const text = reportText(p.name, data.audit.data);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNote("Copied. Paste it into WhatsApp.");
    } catch {
      setNote("Couldn't copy on this device. Use Print instead.");
    }
  }

  async function markSent() {
    try {
      const { prospect } = await api<{ prospect: ProspectDTO }>(`/api/agency/prospects/${p.id}`, {
        method: "PATCH",
        body: { stage: "audit_sent", nextAction: "Follow up on the audit and book the call (SOP 6, step 10)", nextActionDate: addDaysTo(lagosToday(), 2) },
      });
      setData({ ...data!, prospect });
      setNote("Marked as sent. Follow-up set for 2 days from now.");
    } catch (e) {
      setNote(errorText(e));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <ButtonLink href={`/agency/audit?id=${p.id}`} variant="quiet" size="sm">
          <BackIcon className="size-4" />
          Back to the audit
        </ButtonLink>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => print()}>
            <PrintIcon className="size-4" />
            Print or save PDF
          </Button>
          <Button size="sm" onClick={copy}>
            <CopyIcon className="size-4" />
            Copy for WhatsApp
          </Button>
          {p.whatsapp && (
            <a
              href={`https://wa.me/${p.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClass("secondary", "sm")}
            >
              <WhatsAppIcon className="size-4" />
              Open in WhatsApp
            </a>
          )}
          {(p.stage === "new" || p.stage === "audited") && (
            <Button size="sm" variant="primary" onClick={markSent}>
              Mark as sent
            </Button>
          )}
        </div>
      </div>
      {note && (
        <div className="print:hidden" role="status">
          <Banner tone="ok">{note}</Banner>
        </div>
      )}
      <p className="text-sm text-muted print:hidden">
        This is what the clinic sees. It&apos;s never a public link: print it, save it as a PDF, or send the WhatsApp text.
      </p>
      <AuditReport clinicName={p.name} clinicType={p.type} area={p.area} audit={data.audit.data} preparedAt={data.audit.updatedAt} />
    </div>
  );
}
