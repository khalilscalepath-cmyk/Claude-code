import { openDb } from "../client";
import { seedSampleClinic } from "../seed";
import { assertLocalDatabase, describeTarget } from "./guard";

assertLocalDatabase("seed");
const handle = openDb();
try {
  const { results } = await seedSampleClinic(handle.db);
  const tally = results.reduce<Record<string, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, {});
  console.log(`Sample clinic seeded → ${describeTarget()}`, tally);
} finally {
  await handle.close();
}
