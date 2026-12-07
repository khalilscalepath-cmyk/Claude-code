---
name: ui-craft
description: Build or change any screen, component or style in the clinic app (patient booking pages, front-desk views, owner reports, /kit). Use before writing JSX or CSS in clinic/src/app or clinic/src/ui, when adding a component, or when a screen "looks off".
---

# UI craft

The look is warm, dark and editorial: one serif for titles and figures (Newsreader), one
very legible sans for everything a person acts on (Atkinson Hyperlegible Next), clay accent.
`/kit` is the reference. If a screen needs something the kit lacks, add it to the kit first
with every state, then use it.

## Before you write markup
1. Name the one job of the screen and its one primary action. Write the button label first
   ("Book Thursday 9:30", not "Submit").
2. Check `src/ui/` for the part. Reuse, don't fork. New part → `src/ui/<Name>.tsx` + a kit section.
3. Phone first: design at 360px, then widen. Patients are on phones; front desk is on a
   desktop with a phone in hand.

## Rules that are tested or reviewed
- Colours, radii, shadows and type sizes come from `src/ui/tokens.css` only. Raw hex or
  `rgb()` anywhere else fails `tests/unit/architecture.test.ts`. Tailwind's default palette is
  switched off on purpose; if a class like `text-gray-500` "doesn't work", that's why.
- Contrast: text ≥ 4.5:1, outlines/focus ≥ 3:1, on every surface (`tests/unit/contrast.test.ts`).
  Changing a token → run that test.
- Tap targets ≥ 44×44px (`min-h-11`); patient primary buttons `size="lg"` (52px).
- Inputs: label above, never placeholder-as-label; 18px text (`text-lg`) so iOS doesn't zoom;
  right `type`, `inputMode` and `autoComplete`. Mark optional fields, not required ones.
- One primary (accent) button per view. Everything else is secondary or a quiet link.
- Visually-hidden text (`sr-only`) is `position:absolute`: give its scroll container or
  label `relative`, or it can widen the page.
- Headings balance automatically (`text-wrap: balance`); keep "9:30&nbsp;AM" together.
- Motion: colour/opacity transitions ≤ 150ms only. No entrance animations, no spinners where
  the server can render the page.

## Left out on purpose
Gradients, glows, glass/blur, emoji, icon-card rows, stock photos, drop shadows (except
overlays), carousels, modals for main steps on phones, "smart"/"AI"/"powered by" wording.
If a design seems to need one, the screen is solving the wrong problem.

## Done means
`pnpm verify:ui` passes and you have looked at `.verify/<route>/360.png` and `1280.png`
yourself (see the verify-flow skill). Say what you checked.
