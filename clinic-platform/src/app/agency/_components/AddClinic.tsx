"use client";

import { useMemo, useState } from "react";
import { parsePastedList } from "@/lib/agency/prospects";
import { ABUJA_AREAS, type ClinicType } from "@/lib/agency/types";
import { api, ApiError, errorText, type FieldErrors, type ProspectDTO } from "./client";
import { lagosToday } from "./format";
import { Banner, Button, Card, CardHeader, Field, inputClass, Segmented } from "./ui";

const TYPES = [
  { id: "dental" as const, label: "Dental" },
  { id: "medspa" as const, label: "Med spa" },
];
const SOURCES = ["Google Maps", "Instagram", "Referral", "Walked past", "Event"];

function Areas() {
  return (
    <datalist id="abuja-areas">
      {ABUJA_AREAS.map((a) => (
        <option key={a} value={a} />
      ))}
    </datalist>
  );
}

export function AddClinic({ onCreated, onCreatedMany }: { onCreated: (p: ProspectDTO) => void; onCreatedMany: (count: number) => void }) {
  const [mode, setMode] = useState<"one" | "paste">("one");
  return (
    <Card>
      <CardHeader
        title="Add clinics"
        sub="SOP 6, step 1: dental clinics and med spas in one area at a time."
        actions={<Segmented label="How to add" size="sm" value={mode} onChange={setMode} options={[{ id: "one", label: "One" }, { id: "paste", label: "Paste a list" }]} />}
      />
      <Areas />
      {mode === "one" ? <AddOne onCreated={onCreated} /> : <PasteList onCreatedMany={onCreatedMany} />}
    </Card>
  );
}

function AddOne({ onCreated }: { onCreated: (p: ProspectDTO) => void }) {
  const [type, setType] = useState<ClinicType>("dental");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (k: string) => String(form.get(k) ?? "").trim();
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const { prospect } = await api<{ prospect: ProspectDTO }>("/api/agency/prospects", {
        method: "POST",
        body: {
          name: text("name"),
          type,
          area: text("area"),
          whatsapp: text("whatsapp"),
          instagram: text("instagram"),
          website: text("website"),
          contactName: text("contactName"),
          source: text("source"),
          nextAction: text("nextAction"),
          nextActionDate: text("nextActionDate") || null,
        },
      });
      onCreated(prospect);
    } catch (e) {
      setError(errorText(e));
      if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 px-5 py-5 sm:grid-cols-2" noValidate>
      <Field label="Clinic name" error={errors.name?.[0]} className="sm:col-span-2">
        <input name="name" required className={inputClass} autoComplete="off" />
      </Field>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">Type</span>
        <Segmented label="Type" value={type} onChange={setType} options={TYPES} />
      </div>
      <Field label="Area" error={errors.area?.[0]}>
        <input name="area" list="abuja-areas" defaultValue="Wuse II" className={inputClass} />
      </Field>
      <Field label="WhatsApp" hint="The number on their Google or Instagram page">
        <input name="whatsapp" inputMode="tel" className={inputClass} placeholder="0803 123 4567" />
      </Field>
      <Field label="Instagram">
        <input name="instagram" className={inputClass} placeholder="@clinicname" />
      </Field>
      <Field label="Website">
        <input name="website" inputMode="url" className={inputClass} placeholder="clinicname.com" />
      </Field>
      <Field label="Owner or manager">
        <input name="contactName" className={inputClass} />
      </Field>
      <Field label="Found on">
        <input name="source" list="sources" defaultValue="Google Maps" className={inputClass} />
        <datalist id="sources">
          {SOURCES.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </Field>
      <Field label="Next action">
        <input name="nextAction" defaultValue="Run the leak audit (SOP 6)" className={inputClass} />
      </Field>
      <Field label="Due">
        <input name="nextActionDate" type="date" defaultValue={lagosToday()} className={inputClass} />
      </Field>
      {error && (
        <div className="sm:col-span-2">
          <Banner tone="error">{error}</Banner>
        </div>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Adding…" : "Add clinic"}
        </Button>
      </div>
    </form>
  );
}

function PasteList({ onCreatedMany }: { onCreatedMany: (count: number) => void }) {
  const [text, setText] = useState("");
  const [type, setType] = useState<ClinicType>("dental");
  const [area, setArea] = useState("Wuse II");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => parsePastedList(text, { type, area: area.trim() || "Abuja" }), [text, type, area]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const today = lagosToday();
      await api("/api/agency/prospects", {
        method: "POST",
        body: { prospects: rows.map((r) => ({ ...r, source: r.source ?? "List", nextAction: "Run the leak audit (SOP 6)", nextActionDate: today })) },
      });
      onCreatedMany(rows.length);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 px-5 py-5">
      <Field label="One clinic per line" hint="From a spreadsheet or notes. Name first; numbers, @handles, websites and areas are picked out.">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          className={`${inputClass} h-auto py-2 font-mono text-sm`}
          placeholder={"Kestrel Dental, Wuse II, 0803 123 4567, @kestreldental\nOrchid Skin Lounge\tMaitama\t0812 555 0101"}
        />
      </Field>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">Type if not clear</span>
          <Segmented label="Type if not clear" value={type} onChange={setType} options={TYPES} />
        </div>
        <Field label="Area if missing" className="w-48">
          <input value={area} onChange={(e) => setArea(e.target.value)} list="abuja-areas" className={inputClass} />
        </Field>
      </div>
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-raised text-muted">
              <tr>
                <th className="px-3 py-2 font-normal">Name</th>
                <th className="px-3 py-2 font-normal">Type</th>
                <th className="px-3 py-2 font-normal">Area</th>
                <th className="px-3 py-2 font-normal">WhatsApp</th>
                <th className="px-3 py-2 font-normal">Instagram</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-3 py-2">{r.name}</td>
                  <td className="px-3 py-2 text-muted">{r.type === "dental" ? "Dental" : "Med spa"}</td>
                  <td className="px-3 py-2 text-muted">{r.area}</td>
                  <td className="px-3 py-2 text-muted tabular-nums">{r.whatsapp ?? "–"}</td>
                  <td className="px-3 py-2 text-muted">{r.instagram ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {error && <Banner tone="error">{error}</Banner>}
      <div>
        <Button variant="primary" disabled={busy || rows.length === 0} onClick={submit}>
          {busy ? "Adding…" : rows.length ? `Add ${rows.length} ${rows.length === 1 ? "clinic" : "clinics"}` : "Add clinics"}
        </Button>
      </div>
    </div>
  );
}
