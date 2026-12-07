import type { Channel } from "../kinds";

/**
 * The only seam between the platform and an SMS/email vendor. Adapters translate one message
 * into one API call. They hold no policy: consent, quiet hours, caps and opt-outs are decided
 * by the gate before an adapter is ever called. Country/carrier specifics (sender registration,
 * sender IDs) live inside the adapter's own configuration.
 */
export type OutboundPayload = {
  channel: Channel;
  to: string;
  body: string;
  /** Stable per message row; adapters pass it to vendors that support idempotent sends. */
  idempotencyKey: string;
};

export type ProviderResult = { providerMessageId: string };

export interface MessagingProvider {
  readonly name: string;
  send(payload: OutboundPayload): Promise<ProviderResult>;
}
