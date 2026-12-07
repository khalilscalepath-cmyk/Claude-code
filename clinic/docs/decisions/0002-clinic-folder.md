# 0002 — Live in `clinic/` inside the existing repository

**Status:** accepted (Phase 0)

## Context
The platform was started "from scratch", but this session can only write to the existing
repository, which holds an unrelated home-service toolkit (Python, sites, skills).

## Decision
The app is fully self-contained in `clinic/`: its own `package.json`, lockfile, configs,
`CLAUDE.md`, `.claude/` (skills, hooks, settings) and docs. Nothing outside it imports from
it or is changed by it, except three small root files that tools only read from the
repository root:
- `.github/workflows/clinic-ci.yml` — runs only when `clinic/**` changes.
- `lefthook.yml` — git hooks, scoped to `clinic/`.
- `.claude/settings.json` — registers the clinic hooks when Claude Code is opened at the
  repository root; each hook ignores files outside `clinic/`.

## Moving it to its own repository later
Copy `clinic/` to the new repo root, move the workflow (drop the path filter and
`working-directory`), move `lefthook.yml` (drop `root:`), and delete the root
`.claude/settings.json` — `clinic/.claude/settings.json` already registers the same hooks.
