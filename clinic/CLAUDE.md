# Clinic growth platform

Helps a dental / med-spa clinic fill its calendar: easy mobile booking with instant
confirmation, bringing past patients back, reviews and referrals, fast replies to new
inquiries, missed-call recovery, then paid acquisition. Patients never log in; staff and
owners sign in. All data here is synthetic (sample clinic "Cedar Row Dental & Skin").

@AGENTS.md

## Commands (run from `clinic/`)
- `pnpm dev` — app on :3000 with an embedded Postgres (PGlite in `.data/`). First run:
  `pnpm db:reset` (migrate + sample data).
- `pnpm check` — typecheck + lint + unit/integration tests. Must pass before you say "done"
  (the Stop hook runs it). `*.pg.test.ts` also run against real Postgres when
  `TEST_DATABASE_URL` is set (CI sets it).
- `pnpm test:e2e` — browser tests, phone + desktop. `pnpm verify:ui` — screenshots +
  overflow / tap-target / axe / console checks at 360, 390, 768, 1280px → `.verify/`.
- `pnpm db:generate` — after editing `src/db/schema.ts`; commit the SQL it writes.
  `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:reset` (refuses non-local databases).
- `pnpm secrets:scan`, `pnpm format`. Once per clone: `pnpm exec lefthook install` (git hooks:
  secret scan + Biome on commit, typecheck + tests on push).

## Map
- `src/app/` — routes. `(internal)/` = `/kit` and `/dev/*`, a 404 in production.
- `src/ui/` — every visual part + `tokens.css` (the only place colours/sizes live).
  `/kit` shows them all.
- `src/modules/<area>/` — business logic by bucket (messaging, consent, …). Pages call
  modules; modules call `src/db`. No business rules in components.
- `src/modules/messaging/gate.ts` — the only way a message reaches a patient.
- `src/db/` — Drizzle schema, migrations (append-only), client, tenant helpers, seed.
- `src/lib/` — env, logging (redacting), time zones, phones, SMS length, health.
- `src/sample/` — the synthetic clinic. `tests/` — unit, integration (real Postgres in
  memory), e2e, visual. `docs/` — phases, compliance notes, design system, decisions.

## Non-negotiables
1. **Every send goes through the gate.** Consent per purpose, STOP, quiet hours in the
   recipient's time zone, caps and dedupe are enforced there, re-checked when a held
   message comes due. Never call a provider directly. → `send-safety` skill.
2. **Every query is scoped to one clinic.** Use `inClinic(table, clinicId, …)`; the clinic
   id comes from the signed-in staff member, never from the request. New tables get
   `clinic_id`, RLS, and an entry in `TENANT_TABLES`. → `security-check` skill.
3. **Synthetic data only** until a real clinic is onboarded: 555-01xx numbers,
   example.com emails. No real patient data in code, tests, fixtures, logs or screenshots.
4. **Secrets** live in `.env` (never read, printed or committed); names in `.env.example`,
   validation in `src/lib/env.ts`. Logs go through `src/lib/log.ts`.
5. **Migrations are append-only.** Change the schema, generate, review, commit. Never
   `drizzle-kit push`.
6. **Patient-facing words are plain and calm** — no "AI", "bot", "automated", "smart",
   hype or emojis. Say what happened and what happens next. → `patient-copy` skill.
7. **Reviews are never gated**: every patient gets the same review link; low scores also
   alert a manager. Referral rewards default to a thank-you.

## UI
Warm dark editorial, phone first, one primary action per view, generous space, no
decoration. Tokens only (raw colours fail a test), 4.5:1 text contrast, 44px targets,
labels above inputs, 18px inputs. Build in `src/ui` + `/kit` first, then the page.
→ `ui-craft` skill. Prove it in a browser and look at the screenshots yourself.
→ `verify-flow` skill.

## How to work here
- Small vertical slices: schema → module (+ tests) → page → e2e/visual → look → commit.
- Test behaviour, not implementation. Time-dependent code takes a clock; test DST and
  time zones (`America/Chicago` clinic, `America/Los_Angeles` patient).
- Read `node_modules/next/dist/docs/` before using a Next.js API you haven't used in this
  repo; Next 16 differs from older versions (e.g. `proxy.ts` replaces middleware).
- Don't add a dependency without saying why; pin exact versions.
- Phases live in `docs/phases.md`. Finish and verify the current phase before starting the
  next; don't build ahead.
- When something is a decision the clinic or owner must make (copy tone, legal rules,
  pricing), ask instead of guessing, and record the answer in `docs/decisions/`.

## Hooks (`.claude/hooks/`, registered in `.claude/settings.json`)
- Before edits: blocks `.env*` files, hand edits to the lockfile or committed migrations,
  and secret-shaped strings.
- Before shell commands: blocks `drizzle-kit push`, force pushes, `--no-verify`, printing
  `.env` or dumping the environment.
- After edits: formats the file with Biome. On stop: `pnpm check` if `clinic/` changed.
If a hook blocks you, fix the cause; don't route around it.

## Choosing a model for subagents
- **Opus** — planning a phase, schema or architecture changes, security reviews,
  debugging something that resisted one attempt, anything touching the send gate.
- **Sonnet** — default for implementing a planned slice, writing tests, UI work from the kit.
- **Haiku** — quick searches, summarising files or logs, copy-length checks, renames.

## External references
PageSpeed Insights (pagespeed.web.dev) for speed; Hemingway (hemingwayapp.com) for
reading level; Google Business Profile guidelines for reviews and listings — check the
current version before relying on a rule.
