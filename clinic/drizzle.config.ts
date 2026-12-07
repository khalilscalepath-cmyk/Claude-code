import { defineConfig } from "drizzle-kit";

// Migrations are generated from src/db/schema.ts and are append-only once committed.
// Never use `drizzle-kit push`: every change goes through a reviewed migration file.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  strict: true,
  verbose: true,
});
