"use client";

import { useEffect, useState } from "react";
import type { SourcesReport } from "@/lib/agency/sources";
import { api, errorText } from "../../_components/client";
import { Banner, Card, CardHeader, Loading, PageHeader, Segmented } from "../../_components/ui";

type Month = "this" | "last";
interface Response {
  month: Month;
  storage: "database" | "sandbox";
  clinics: SourcesReport[];
}

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");

function Table({ report }: { report: SourcesReport }) {
  if (!report.rows.length) return <p className="px-5 py-6 text-sm text-muted">No booking requests in {report.month} yet.</p>;
  // Four columns, campaign under the source, so a phone shows every count without scrolling sideways.
  const num = "px-2 py-2 text-right sm:px-3";
  const head = "whitespace-nowrap font-normal";
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-line text-left text-muted">
          <th scope="col" className="py-2 pr-2 pl-4 font-normal sm:pl-5">Source</th>
          <th scope="col" className={`${num} ${head}`}>Requests</th>
          <th scope="col" className={`${num} ${head}`}>Confirmed</th>
          <th scope="col" className={`${num} pr-4 sm:pr-5 ${head}`}>Came in</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {report.rows.map((row) => (
          <tr key={`${row.source}|${row.campaign ?? ""}`} className="border-b border-line align-top last:border-b-0">
            <th scope="row" className="py-2 pr-2 pl-4 text-left font-normal sm:pl-5">
              <span className="block font-medium">{row.source}</span>
              {row.campaign && <span className="block text-xs [overflow-wrap:anywhere] text-muted">{row.campaign}</span>}
            </th>
            <td className={num}>{row.bookings}</td>
            <td className={num}>
              {row.confirmed} <span className="text-muted">({pct(row.confirmed, row.bookings)})</span>
            </td>
            <td className={`${num} pr-4 sm:pr-5`}>{row.visited}</td>
          </tr>
        ))}
      </tbody>
      <tfoot className="tabular-nums">
        <tr className="border-t border-line">
          <th scope="row" className="py-2 pr-2 pl-4 text-left font-medium sm:pl-5">All sources</th>
          <td className={`${num} font-medium`}>{report.total.bookings}</td>
          <td className={`${num} font-medium`}>
            {report.total.confirmed} <span className="font-normal text-muted">({pct(report.total.confirmed, report.total.bookings)})</span>
          </td>
          <td className={`${num} pr-4 font-medium sm:pr-5`}>{report.total.visited}</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** Bookings by source (SOP 10): which ads and links bring requests that turn into visits. */
export function SourcesView() {
  const [month, setMonth] = useState<Month>("this");
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api<Response>(`/api/agency/sources?month=${month}`).then(
      (d) => {
        if (!live) return;
        setData(d);
        setError(null);
      },
      (e) => live && setError(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [month]);

  return (
    <>
      <PageHeader
        title="Bookings by source"
        sub="Where each month's booking requests came from, and how many became visits. Tag every ad link (SOP 10)."
        actions={
          <Segmented
            label="Month"
            value={month}
            onChange={setMonth}
            options={[
              { id: "this", label: "This month" },
              { id: "last", label: "Last month" },
            ]}
          />
        }
      />
      <div className="flex flex-col gap-4">
        {error && <Banner tone="error">{error}</Banner>}
        {data?.storage === "sandbox" && (
          <Banner tone="warn">
            <span className="font-medium">Sandbox.</span> These are this server&apos;s [DEMO DATA] bookings and reset on redeploy.
          </Banner>
        )}
        {!data && !error && <Loading what="bookings" />}
        {data?.month === month &&
          data.clinics.map((report) => (
            <Card key={report.clientId}>
              <CardHeader title={report.clinic} sub={`${report.month}, ${report.from} to ${report.to}`} />
              <Table report={report} />
            </Card>
          ))}
        <p className="text-xs text-muted">
          A link tagged <code className="[overflow-wrap:anywhere]">?utm_source=instagram&amp;utm_medium=paid&amp;utm_campaign=june-checkup</code> shows as
          &ldquo;instagram (paid)&rdquo; with that campaign. Untagged visits show as &ldquo;Booking page, no tag&rdquo;.
        </p>
      </div>
    </>
  );
}
