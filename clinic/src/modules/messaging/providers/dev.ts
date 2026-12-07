import type { MessagingProvider } from "./types";

/**
 * Local adapter: delivers nothing. The outbound_messages row is the record, and
 * /dev/outbox shows exactly what would have gone out.
 */
export const devProvider: MessagingProvider = {
  name: "dev",
  async send(payload) {
    return { providerMessageId: `dev_${payload.idempotencyKey}` };
  },
};
