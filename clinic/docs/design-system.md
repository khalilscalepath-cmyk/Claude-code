# Design system

The reference is the running `/kit` page; the source of truth is `src/ui/tokens.css`
and `src/ui/*.tsx`. Rules for building screens are in `.claude/skills/ui-craft/SKILL.md`.

## Direction
Warm, dark, editorial and calm — closer to a good printed appointment card than to a
software dashboard. One clay accent marks the next action and focus, nothing else.

## Tokens
- **Colour:** canvas → surface → raised for depth (no shadows except overlays); `line` for
  hairlines, `line-strong` for control outlines (≥ 3:1); `ink`, `ink-muted`, `ink-subtle`
  for text (all ≥ 4.5:1 on every surface); `accent` + `accent-ink`; positive / caution /
  critical with soft backgrounds. Contrast is unit-tested and shown live in `/kit`.
- **Type:** Newsreader (serif) for headings and figures; Atkinson Hyperlegible Next (sans)
  for everything people read to act. Patient body 18px; inputs 18px.
- **Space:** 4px grid, used generously. **Radius:** 4 / 8 / 14px. **Targets:** ≥ 44px.
- Tailwind's default palette, radii, shadows and sizes are switched off, so only tokens work.

## Checked automatically
Contrast pairs, no raw colours outside tokens, no product buzzwords in UI copy, and per
route × 4 viewports: no sideways scroll, tap targets, axe (serious/critical), console errors.

## Open design question
Atkinson Hyperlegible Next draws zero with a slash (helps tell 0 from O in phone numbers
and codes) and the shipped font has no plain-zero alternate. It reads slightly technical
in times and addresses ("10:00", "Suite 200"). Time slots now use the serif. Options: keep
it (legibility for older and low-vision patients), or switch the sans to one with a plain
zero (e.g. Public Sans or Source Sans 3) — a one-file change in `src/ui/fonts.ts`.
