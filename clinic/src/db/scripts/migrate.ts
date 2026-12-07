import { openDb } from "../client";
import { describeTarget } from "./guard";

const handle = openDb();
try {
  await handle.migrate();
  console.log(`Migrations applied → ${describeTarget()}`);
} finally {
  await handle.close();
}
