# 0001 — Stack

**Status:** accepted (Phase 0)

## Decision
- **Next.js 16 (App Router) + React 19 + TypeScript (strict).** Server-rendered patient pages
  are fast on phones and need no client state for most steps. TypeScript 5.9: version 7's
  compiler API is not yet stable for tooling.
- **Postgres + Drizzle ORM.** Relational data (clinics, contacts, consent, messages) with
  constraints that do real work: unique dedupe keys, E.164 checks, RLS. Drizzle keeps SQL
  visible and migrations as committed files. Hosted Postgres in production;
  **PGlite** (Postgres in WebAssembly) for local dev and tests, so tests run against real
  Postgres semantics with no Docker.
- **Tailwind CSS v4 with our own `@theme`** (defaults cleared) — tokens in one file.
- **Biome** for lint + format (one fast tool), **Vitest** for unit/integration,
  **Playwright + axe** for browser, accessibility and visual checks.
- **zod** for env and input validation; **libphonenumber-js** for phones;
  **@date-fns/tz** for time zones; **lefthook** for git hooks.
- Messaging behind a provider adapter (`dev` only for now); no provider chosen until a real
  clinic's country and needs are known.

## Consequences
- Exact versions are pinned; upgrades are deliberate changes with their own checks.
- Next 16 differs from older docs; `AGENTS.md` points to the bundled docs.
