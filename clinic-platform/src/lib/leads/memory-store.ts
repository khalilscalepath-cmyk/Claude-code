import { RECEIPT_RANK, type Lead, type Message, type NewLead, type NewMessage, type Store } from "./types";

/**
 * Sandbox store: keeps everything in memory so the demo works with zero setup.
 * On Vercel each server instance has its own memory and it resets on redeploy,
 * so this is for demos only. Set DATABASE_URL for real clinics.
 */
interface SandboxData {
  leads: Lead[];
  messages: Message[];
  optOuts: { clientId: string; phone: string; source: string; createdAt: Date }[];
}
const globalForStore = globalThis as unknown as { __sandbox?: SandboxData };

const KEEP = 500;

export function createMemoryStore(): Store {
  const data = (globalForStore.__sandbox ??= { leads: [], messages: [], optOuts: [] });
  const trim = <T>(list: T[]) => {
    if (list.length > KEEP) list.length = KEEP;
  };

  return {
    kind: "sandbox",
    leads: {
      async create(input: NewLead) {
        const lead: Lead = {
          ...input,
          ipHash: input.ipHash ?? null,
          id: crypto.randomUUID(),
          status: "new",
          firstResponseAt: null,
          responseSeconds: null,
        };
        data.leads.unshift(lead);
        trim(data.leads);
        return lead;
      },
      async list({ clientId, limit = 50 } = {}) {
        return data.leads.filter((l) => !clientId || l.clientId === clientId).slice(0, limit);
      },
      async latestByPhone(phone, clientIds) {
        return data.leads.find((l) => l.phone === phone && (!clientIds || clientIds.includes(l.clientId))) ?? null;
      },
      async countByIpSince(ipHash, since) {
        return data.leads.filter((l) => l.ipHash === ipHash && l.createdAt >= since).length;
      },
      async recordResponse(id, at, seconds) {
        const lead = data.leads.find((l) => l.id === id);
        if (lead && !lead.firstResponseAt) {
          lead.firstResponseAt = at;
          lead.responseSeconds = seconds;
        }
      },
    },
    messages: {
      async create(input: NewMessage) {
        const message: Message = {
          ...input,
          id: crypto.randomUUID(),
          createdAt: input.createdAt ?? new Date(),
          sentAt: input.sentAt ?? null,
          deliveredAt: null,
          readAt: null,
        };
        data.messages.unshift(message);
        trim(data.messages);
        return message;
      },
      async update(id, patch) {
        const message = data.messages.find((m) => m.id === id);
        if (message) Object.assign(message, patch);
      },
      async applyReceipt(providerMessageId, status, at, error) {
        const message = data.messages.find((m) => m.providerMessageId === providerMessageId);
        if (!message) return null;
        if ((RECEIPT_RANK[status] ?? 0) <= (RECEIPT_RANK[message.status] ?? 0)) return message;
        message.status = status;
        if (status === "sent") message.sentAt ??= at;
        if (status === "delivered") message.deliveredAt = at;
        if (status === "read") {
          message.readAt = at;
          message.deliveredAt ??= at;
        }
        if (status === "failed") message.error = error ?? "Delivery failed";
        return message;
      },
      async list({ clientId, leadId, limit = 50 } = {}) {
        return data.messages
          .filter((m) => (!clientId || m.clientId === clientId) && (!leadId || m.leadId === leadId))
          .slice(0, limit);
      },
      async countSince({ to, kind, since, statuses }) {
        return data.messages.filter(
          (m) => m.to === to && m.kind === kind && m.createdAt >= since && statuses.includes(m.status),
        ).length;
      },
    },
    optOuts: {
      async add(clientId, phone, source) {
        if (!data.optOuts.some((o) => o.clientId === clientId && o.phone === phone)) {
          data.optOuts.push({ clientId, phone, source, createdAt: new Date() });
        }
      },
      async has(clientId, phone) {
        return data.optOuts.some((o) => o.clientId === clientId && o.phone === phone);
      },
    },
  };
}
