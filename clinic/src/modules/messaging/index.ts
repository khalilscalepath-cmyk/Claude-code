import { getDb } from "@/db/client";
import { getEnv } from "@/lib/env";
import { createGate, type Gate } from "./gate";
import { getProvider } from "./providers";

export type { GateResult, SendRequest } from "./gate";
export { createGate, GateError } from "./gate";
export type { Channel, ConsentPurpose, MessageKind } from "./kinds";
export { KIND_RULES } from "./kinds";
export { reasonLabel } from "./reasons";

let gate: Gate | undefined;

/** The app-wide gate, wired to the configured provider and the global kill switch. */
export function getGate(): Gate {
  gate ??= createGate({
    db: getDb(),
    provider: getProvider(),
    globalPaused: () => getEnv().SENDING_PAUSED,
  });
  return gate;
}
