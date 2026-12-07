import { z } from "zod";

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);
const flag = z.preprocess(emptyToUndefined, z.stringbool().default(false));

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .regex(/^postgres(ql)?:\/\//, "must be a postgres:// URL")
        .optional(),
    ),
    PGLITE_DIR: z.preprocess(emptyToUndefined, z.string().default(".data/pglite")),
    APP_URL: z.preprocess(emptyToUndefined, z.url().default("http://localhost:3000")),
    ENABLE_INTERNAL_ROUTES: flag,
    MESSAGING_PROVIDER: z.preprocess(emptyToUndefined, z.enum(["dev"]).default("dev")),
    SENDING_PAUSED: flag,
    HEALTH_TOKEN: z.preprocess(
      emptyToUndefined,
      z.string().min(16, "use at least 16 characters").optional(),
    ),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && !env.DATABASE_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "required in production (embedded PGlite is for local use only)",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Parse an env-like record. Throws with variable names only — never values. */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `${i.path.join(".") || "env"}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration — ${problems}`);
  }
  return result.data;
}

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Test helper: forget the cached env so the next getEnv() re-reads process.env. */
export function resetEnvCache(): void {
  cached = undefined;
}
