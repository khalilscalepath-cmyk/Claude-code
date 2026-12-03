/**
 * Runs before every build (npm run prebuild). Stops a production deploy of a live clinic
 * that has no database. See src/lib/build-gate.ts.
 */
import { getActiveClient } from "@/config/client.config";
import { liveDatabaseGate } from "@/lib/build-gate";

const client = getActiveClient();
const result = liveDatabaseGate({
  clientId: client.id,
  mode: client.mode,
  databaseUrl: process.env.DATABASE_URL,
  vercelEnv: process.env.VERCEL_ENV,
});
if (result.ok) {
  console.log(result.note);
} else {
  console.error(`\nBuild stopped: ${result.message}\n`);
  process.exit(1);
}
