import type { Lead, LeadStore, NewLead } from "./types";

/**
 * Sandbox store: keeps leads in memory so the demo works with zero setup.
 * On Vercel each server instance has its own memory and it resets on redeploy,
 * so this is for demos only. Set DATABASE_URL for real clinics.
 */
const globalForStore = globalThis as unknown as { __sandboxLeads?: Lead[] };

export function createMemoryStore(): LeadStore {
  const leads = (globalForStore.__sandboxLeads ??= []);
  return {
    kind: "sandbox",
    async create(input: NewLead) {
      const lead: Lead = {
        ...input,
        id: crypto.randomUUID(),
        status: "new",
        firstResponseAt: null,
        responseSeconds: null,
      };
      leads.unshift(lead);
      if (leads.length > 500) leads.length = 500;
      return lead;
    },
    async list({ clientId, limit = 50 } = {}) {
      return leads.filter((l) => !clientId || l.clientId === clientId).slice(0, limit);
    },
  };
}
