---
name: verify-flow
description: Prove a clinic app change works in a real browser before calling it done. Use after any change to a page, component, route, form or copy in clinic/, when asked to "check it", "screenshot it" or "make sure it works on mobile", and before committing UI work.
---

# Verify a flow

Tests prove logic; screenshots prove the screen. Do both, then look.

## Loop
1. `pnpm check` — typecheck, lint, unit + integration tests (the Stop hook runs this too).
2. New or changed page → add it to `tests/visual/routes.ts` in the same change.
3. `pnpm verify:ui` — for every route × 360/390/768/1280px it writes
   `.verify/<route>/<viewport>.png` and fails on: sideways scroll, tap targets < 44px,
   serious/critical axe issues, console errors. It starts the app itself on port 3100 with
   a freshly reset sample database.
4. Open the screenshots with the Read tool — at least 360 and 1280 for every page you
   touched. Full-page shots of long pages: crop into ~1700px slices first.
   Look for: wrapped or orphaned words in headings, things touching the edges, two things
   competing for attention, the primary action below the fold on a phone, empty or
   placeholder text, anything that reads like a template.
5. Behaviour → `tests/e2e/*.spec.ts` (`pnpm test:e2e`, mobile + desktop). Test what the
   person does ("choosing a day shows its times"), by role and name, not CSS classes.
6. Fix, rerun, look again. Report what you looked at and what you changed because of it.

## When something fails
- Overflow: the report names the element that sticks out and the page width. Usual causes:
  a `min-w` on a flex child (add `min-w-0`), long unbroken text (`break-words`), absolute
  `sr-only` text inside a scroller (make the scroller `relative`).
- Tap target: grow the element (`min-h-11`, padding), don't exempt it. Inline links inside
  running text are already exempt (WCAG 2.5.8).
- axe: fix the markup. Never add a rule exclusion to make it pass.
- Console error: a hydration mismatch usually means a date/time rendered differently on
  server and client; format on the server in the clinic's time zone.

Never update a test to match broken behaviour, and never mark work done with a failing
check — say what is failing instead.
