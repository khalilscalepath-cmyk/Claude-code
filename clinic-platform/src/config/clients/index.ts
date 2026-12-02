/**
 * Registry of every clinic this codebase can serve.
 * Add one line per clinic; CLIENT_ID picks which one a deployment shows.
 */
import type { ClientConfigInput } from "../client.config";
import { demoDental } from "./demo-dental";
import { demoMedspa } from "./demo-medspa";

export const clientRegistry: Record<string, ClientConfigInput> = {
  [demoDental.id]: demoDental,
  [demoMedspa.id]: demoMedspa,
};
