import {
  fromSource,
  laterFieldDefaults,
  RECEIPT_RANK,
  type Lead,
  type Message,
  type NewLead,
  type NewMessage,
  type ScheduledMessage,
  type Store,
} from "./types";

/**
 * Sandbox store: keeps everything in memory so the demo works with zero setup.
 * On Vercel each server instance has its own memory and it resets on redeploy,
 * so this is for demos only. Set DATABASE_URL for real clinics.
 */
interface SandboxData {
  leads: Lead[];
  messages: Message[];
  optOuts: { clientId: string; phone: string; source: string; createdAt: Date }[];
  scheduled: ScheduledMessage[];
}
const globalForStore = globalThis as unknown as { __sandbox?: SandboxData };

const KEEP = 500;

export function createMemoryStore(): Store {
  const data = (globalForStore.__sandbox ??= { leads: [], messages: [], optOuts: [], scheduled: [] });
  data.scheduled ??= []; // a sandbox created before Milestone 4 in the same process
  const trim = <T>(list: T[]) => {
    if (list.length > KEEP) list.length = KEEP;
  };
  const createLead = (input: NewLead): Lead => {
    const lead: Lead = {
      ...laterFieldDefaults(),
      ...input,
      ipHash: input.ipHash ?? null,
      id: crypto.randomUUID(),
      status: input.status ?? "new",
      firstResponseAt: null,
      responseSeconds: null,
    };
    data.leads.unshift(lead);
    trim(data.leads);
    return lead;
  };

  return {
    kind: "sandbox",
    leads: {
      async create(input: NewLead) {
        return createLead(input);
      },
      async createUnique(input: NewLead) {
        return data.leads.some((l) => l.reference === input.reference) ? null : createLead(input);
      },
      async list({ clientId, limit = 50, since } = {}) {
        return data.leads
          .filter((l) => (!clientId || l.clientId === clientId) && (!since || l.createdAt >= since))
          .slice(0, limit);
      },
      async get(id) {
        return data.leads.find((l) => l.id === id) ?? null;
      },
      async update(id, patch) {
        const lead = data.leads.find((l) => l.id === id);
        if (!lead) return null;
        Object.assign(lead, patch);
        return lead;
      },
      async byReviewCode(code) {
        return data.leads.find((l) => l.reviewCode === code) ?? null;
      },
      async byReferralCode(clientId, code) {
        return data.leads.find((l) => l.clientId === clientId && l.referralCode === code) ?? null;
      },
      async listByPhone(clientId, phone) {
        return data.leads.filter((l) => l.clientId === clientId && l.phone === phone);
      },
      async forDesk({ clientId, since, from, to, limit = 300 }) {
        return data.leads
          .filter(
            (l) =>
              l.clientId === clientId &&
              (l.status === "new" ||
                l.createdAt >= since ||
                (l.statusChangedAt !== null && l.statusChangedAt >= since) ||
                (l.appointmentAt !== null && l.appointmentAt >= from && l.appointmentAt < to)),
          )
          .slice(0, limit);
      },
      async appointmentsBetween(from, to, clientIds) {
        return data.leads.filter(
          (l) =>
            l.status === "booked" &&
            l.appointmentAt !== null &&
            l.appointmentAt >= from &&
            l.appointmentAt < to &&
            (!clientIds || clientIds.includes(l.clientId)),
        );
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
      async list({ clientId, leadId, limit = 50, since, kinds } = {}) {
        return data.messages
          .filter(
            (m) =>
              (!clientId || m.clientId === clientId) &&
              (!leadId || m.leadId === leadId) &&
              (!since || m.createdAt >= since) &&
              (!kinds || kinds.includes(m.kind)),
          )
          .slice(0, limit);
      },
      async countSince({ to, kind, since, statuses }) {
        const kinds = Array.isArray(kind) ? kind : [kind];
        return data.messages.filter(
          (m) => m.to === to && kinds.includes(m.kind) && m.createdAt >= since && statuses.includes(m.status),
        ).length;
      },
    },
    scheduled: {
      async enqueue(input) {
        const existing = data.scheduled.find((r) => r.dedupeKey === input.dedupeKey);
        if (existing) {
          if (existing.status !== "cancelled") return null;
          Object.assign(existing, {
            status: "queued",
            dueAt: input.dueAt,
            appointmentAt: input.appointmentAt ?? null,
            attempts: 0,
            reason: null,
            updatedAt: new Date(),
          });
          return existing;
        }
        const row: ScheduledMessage = {
          ...input,
          appointmentAt: input.appointmentAt ?? null,
          id: crypto.randomUUID(),
          status: "queued",
          attempts: 0,
          reason: null,
          messageId: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        data.scheduled.unshift(row);
        if (data.scheduled.length > KEEP * 4) data.scheduled.length = KEEP * 4;
        return row;
      },
      async due(now, { clientIds, limit = 200 } = {}) {
        return data.scheduled
          .filter((r) => r.status === "queued" && r.dueAt <= now && (!clientIds || clientIds.includes(r.clientId)))
          .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
          .slice(0, limit);
      },
      async claim(id, now) {
        const row = data.scheduled.find((r) => r.id === id);
        if (!row || row.status !== "queued") return false;
        row.status = "sending";
        row.attempts += 1;
        row.updatedAt = now;
        return true;
      },
      async release(id, now, dueAt) {
        const row = data.scheduled.find((r) => r.id === id);
        if (row && row.status === "sending") Object.assign(row, { status: "queued", updatedAt: now, ...(dueAt ? { dueAt } : {}) });
      },
      async finish(id, patch, now) {
        const row = data.scheduled.find((r) => r.id === id);
        if (row) Object.assign(row, { reason: null, ...patch, updatedAt: now });
      },
      async cancel(leadId, kinds, now) {
        let n = 0;
        for (const row of data.scheduled) {
          if (row.leadId === leadId && row.status === "queued" && kinds.includes(row.kind)) {
            Object.assign(row, { status: "cancelled", updatedAt: now });
            n++;
          }
        }
        return n;
      },
      async list({ clientId, leadId, leadIds, kinds, since, limit = 500 } = {}) {
        return data.scheduled
          .filter(
            (r) =>
              (!clientId || r.clientId === clientId) &&
              (!leadId || r.leadId === leadId) &&
              (!leadIds || leadIds.includes(r.leadId)) &&
              (!kinds || kinds.includes(r.kind)) &&
              (!since || r.updatedAt >= since),
          )
          .slice(0, limit);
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
    async clearBookings({ clientIds, source, keepLeadId }) {
      const gone = new Set(
        data.leads
          .filter((l) => clientIds.includes(l.clientId) && l.id !== keepLeadId && (!source || fromSource(l.source, source)))
          .map((l) => l.id),
      );
      // Without a source, everything at the clinics goes, including messages with no booking (a
      // simulated reply); with one, only the messages of the bookings removed.
      const drop = (row: { clientId: string; leadId: string | null }) =>
        (row.leadId !== null && gone.has(row.leadId)) || (!source && clientIds.includes(row.clientId) && row.leadId !== keepLeadId);
      const before = { leads: data.leads.length, messages: data.messages.length, scheduled: data.scheduled.length };
      data.leads = data.leads.filter((l) => !gone.has(l.id));
      data.messages = data.messages.filter((m) => !drop(m));
      data.scheduled = data.scheduled.filter((r) => !drop(r));
      return {
        leads: before.leads - data.leads.length,
        messages: before.messages - data.messages.length,
        scheduled: before.scheduled - data.scheduled.length,
      };
    },
  };
}
