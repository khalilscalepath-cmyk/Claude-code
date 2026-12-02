import { ASSUMPTION_FIELDS, assumptionValue, computeLeaks } from "@/lib/agency/leaks";
import type { AuditData, ClinicType } from "@/lib/agency/types";
import { formatMoney } from "@/lib/money";

/**
 * The leak report a clinic owner reads (printed, saved as PDF or summarised on WhatsApp).
 * Outcome words only; the copy guard checks this file. Every ₦ figure sits next to the
 * numbers it came from.
 */
export interface AuditReportProps {
  clinicName: string;
  clinicType: ClinicType;
  area: string;
  audit: AuditData;
  /** ISO time the audit was last saved. */
  preparedAt: string;
}

const naira = (n: number) => formatMoney(n, "NGN");

export function AuditReport({ clinicName, clinicType, area, audit, preparedAt }: AuditReportProps) {
  const { leaks, total } = computeLeaks(audit);
  const prepared = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(
    new Date(preparedAt),
  );
  const counted = leaks.filter((l) => l.monthly);
  const competitors = audit.google.competitors.filter((c) => c.name.trim());

  return (
    <article className="mx-auto max-w-3xl rounded-xl border border-line bg-card px-6 py-8 text-fg md:px-12 md:py-12 print:max-w-none print:rounded-none print:border-0 print:p-0">
      <header>
        <p className="text-sm text-muted">New-patient check · {prepared}</p>
        <h1 className="mt-2 text-3xl font-medium">{clinicName}</h1>
        <p className="mt-1 text-muted">
          {clinicType === "dental" ? "Dental clinic" : "Med spa"} · {area}, Abuja
        </p>
      </header>

      {total > 0 ? (
        <div className="mt-8 rounded-lg bg-raised px-5 py-5 print:border print:border-line">
          <p className="text-sm text-muted">New-patient value slipping away, estimated</p>
          <p className="mt-1 text-4xl font-medium tabular-nums">
            {naira(total)} <span className="text-lg font-normal text-muted">a month</span>
          </p>
          <p className="mt-2 text-sm text-muted">
            An estimate from the numbers at the end of this report, not your accounts. Change any number and the total
            changes with it.
          </p>
        </div>
      ) : null}

      <section className="mt-10">
        <h2 className="text-lg font-medium">What we found</h2>
        {leaks.length === 0 ? (
          <p className="mt-3 text-muted">We didn&apos;t find any gaps in how new patients are answered. Well done.</p>
        ) : (
          <ol className="mt-2">
            {leaks.map((leak, i) => (
              <li key={leak.id} className="break-inside-avoid border-b border-line py-6 last:border-b-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <h3 className="text-base font-medium">
                    <span className="mr-2 text-muted tabular-nums">{i + 1}.</span>
                    {leak.title}
                  </h3>
                  <p className="text-sm whitespace-nowrap tabular-nums text-muted">
                    {leak.monthly ? (
                      <>
                        <span className="text-base font-medium text-fg">{naira(leak.monthly)}</span> a month
                      </>
                    ) : (
                      "Not counted in the total"
                    )}
                  </p>
                </div>
                <ul className="mt-3 flex list-disc flex-col gap-1 pl-5 text-muted marker:text-field">
                  {leak.evidence.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
                <p className="mt-3">
                  <span className="font-medium">The fix: </span>
                  {leak.fix}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {competitors.length > 0 && (
        <section className="mt-8 break-inside-avoid">
          <h2 className="text-lg font-medium">Google reviews next to the clinics nearby</h2>
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th scope="col" className="py-2 font-normal">Clinic</th>
                <th scope="col" className="py-2 text-right font-normal">Rating</th>
                <th scope="col" className="py-2 text-right font-normal">Reviews</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              <tr className="border-b border-line font-medium">
                <td className="py-2">{clinicName}</td>
                <td className="py-2 text-right">{audit.google.rating?.toFixed(1) ?? "–"}</td>
                <td className="py-2 text-right">{audit.google.reviews ?? "–"}</td>
              </tr>
              {competitors.map((c) => (
                <tr key={c.name} className="border-b border-line last:border-b-0">
                  <td className="py-2">{c.name}</td>
                  <td className="py-2 text-right">{c.rating?.toFixed(1) ?? "–"}</td>
                  <td className="py-2 text-right">{c.reviews ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {counted.length > 0 && (
        <section className="mt-10 break-inside-avoid">
          <h2 className="text-lg font-medium">How the estimate is worked out</h2>
          <table className="mt-3 w-full text-left text-sm">
            <tbody className="tabular-nums">
              {counted.map((l) => (
                <tr key={l.id} className="border-b border-line align-top">
                  <th scope="row" className="py-2 pr-4 font-normal">{l.title}</th>
                  <td className="py-2 pr-4 text-muted">{l.working}</td>
                  <td className="py-2 text-right whitespace-nowrap">{naira(l.monthly ?? 0)}</td>
                </tr>
              ))}
              <tr className="font-medium">
                <th scope="row" className="py-2 pr-4">Total a month</th>
                <td />
                <td className="py-2 text-right whitespace-nowrap">{naira(total)}</td>
              </tr>
            </tbody>
          </table>

          <h3 className="mt-8 text-base font-medium">The numbers we used</h3>
          <dl className="mt-3 grid gap-x-8 text-sm sm:grid-cols-2">
            {ASSUMPTION_FIELDS.map((f) => (
              <div key={f.key} className="flex justify-between gap-4 border-b border-line py-2">
                <dt className="text-muted">{f.label}</dt>
                <dd className="whitespace-nowrap tabular-nums">{assumptionValue(f.kind, audit.assumptions[f.key])}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <footer className="mt-10 border-t border-line pt-6 break-inside-avoid">
        <h2 className="text-base font-medium">Next step</h2>
        <p className="mt-2 text-muted">
          A 20-minute call. You book a test visit on your own phone, see the WhatsApp reply arrive within seconds, and we
          go through each fix above with your numbers.
        </p>
      </footer>
    </article>
  );
}
