import { getEnv } from "@/lib/env";
import { devProvider } from "./dev";
import type { MessagingProvider } from "./types";

const PROVIDERS: Record<string, MessagingProvider> = {
  dev: devProvider,
};

export function getProvider(): MessagingProvider {
  const name = getEnv().MESSAGING_PROVIDER;
  const provider = PROVIDERS[name];
  if (!provider) throw new Error(`Unknown MESSAGING_PROVIDER "${name}"`);
  return provider;
}

export type { MessagingProvider, OutboundPayload, ProviderResult } from "./types";
