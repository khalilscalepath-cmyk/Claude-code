import { demoProspects } from "./seed";
import type { AgencySettings, AgencyStore, Audit, Prospect } from "./types";

/**
 * Sandbox store for the hub: in memory, seeded with [DEMO DATA] clinics. On Vercel each
 * server instance has its own memory and it resets on redeploy, so connect a database to
 * keep real prospects.
 */
interface AgencySandbox {
  prospects: Prospect[];
  audits: Map<string, Audit>;
  settings: AgencySettings | null;
  logins: { ipHash: string; ok: boolean; at: Date }[];
}
const globalForAgency = globalThis as unknown as { __agencySandbox?: AgencySandbox };

function seed(now: Date): AgencySandbox {
  const data: AgencySandbox = { prospects: [], audits: new Map(), settings: null, logins: [] };
  for (const { fields, audit } of demoProspects(now)) {
    const prospect: Prospect = { ...fields, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
    data.prospects.push(prospect);
    if (audit) data.audits.set(prospect.id, { prospectId: prospect.id, data: audit, createdAt: now, updatedAt: now });
  }
  return data;
}

/** Forget everything in the sandbox (the next call re-seeds the demo clinics). */
export function resetAgencySandbox() {
  delete globalForAgency.__agencySandbox;
}

export function createAgencyMemoryStore(): AgencyStore {
  const data = (globalForAgency.__agencySandbox ??= seed(new Date()));
  const clone = <T>(value: T): T => structuredClone(value);

  return {
    kind: "sandbox",
    prospects: {
      async list() {
        return clone([...data.prospects].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()));
      },
      async get(id) {
        const found = data.prospects.find((p) => p.id === id);
        return found ? clone(found) : null;
      },
      async create(fields, now) {
        const prospect: Prospect = { ...clone(fields), id: crypto.randomUUID(), createdAt: now, updatedAt: now };
        data.prospects.unshift(prospect);
        return clone(prospect);
      },
      async update(id, fields, now) {
        const found = data.prospects.find((p) => p.id === id);
        if (!found) return null;
        Object.assign(found, clone(fields), { updatedAt: now });
        return clone(found);
      },
      async remove(id) {
        const before = data.prospects.length;
        data.prospects = data.prospects.filter((p) => p.id !== id);
        data.audits.delete(id);
        return data.prospects.length < before;
      },
    },
    audits: {
      async list() {
        return clone([...data.audits.values()]);
      },
      async get(prospectId) {
        const audit = data.audits.get(prospectId);
        return audit ? clone(audit) : null;
      },
      async save(prospectId, auditData, now) {
        const existing = data.audits.get(prospectId);
        const audit: Audit = { prospectId, data: clone(auditData), createdAt: existing?.createdAt ?? now, updatedAt: now };
        data.audits.set(prospectId, audit);
        return clone(audit);
      },
    },
    settings: {
      async get() {
        return data.settings ? clone(data.settings) : null;
      },
      async set(value) {
        data.settings = clone(value);
      },
    },
    logins: {
      async record(ipHash, ok, at) {
        data.logins.push({ ipHash, ok, at });
        if (data.logins.length > 1000) data.logins.splice(0, data.logins.length - 1000);
      },
      async failuresSince(ipHash, since) {
        return data.logins.filter((l) => l.ipHash === ipHash && !l.ok && l.at >= since).length;
      },
    },
  };
}
