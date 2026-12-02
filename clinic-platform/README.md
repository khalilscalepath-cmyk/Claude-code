# Clinic Growth Platform

A booking page and patient follow-up system for private dental clinics and med spas, built to
launch in Abuja and later serve US/UK clinics and multi-location groups. One codebase serves any
clinic: everything clinic-specific lives in a single config file.

**Milestones 1 to 3 (this version):** the mobile booking page with the top offer, a Dental /
Med spa demo switcher and the one-question-at-a-time booking card. Each request is saved and
confirmed on WhatsApp within seconds, with Prices / Location / Change time buttons that answer
themselves, and the front desk gets an email. It runs with **zero API keys** in Demo/Sandbox
mode: the page shows the exact message a patient would get, and nothing is sent.

**Milestone 3** adds the agency hub at `/agency`, behind a PIN: a tracker for the clinics you're
talking to, a leak audit that turns a mystery-shop test into a ₦-a-month estimate and a client
report, the SOP checklists, and controls for running the live demo on a sales call.

| Employee | What it does | Status |
|---|---|---|
| #1 Booking page | Fast mobile page, voucher, 3-step booking | ✅ Milestone 1 |
| #4 Instant reply | WhatsApp confirmation in seconds, button answers, front-desk email, response time logged | ✅ Milestone 2 |
| Agency hub | `/agency`: clinic tracker, leak audit and report, checklists, live demo controls | ✅ Milestone 3 |
| #2 Recall | Daily `/api/cron/reactivate`: recalls, reminders, no-show reschedules | Milestone 4 |
| #3 Reviews → referrals | `/api/webhooks/visit-completed`: review link, then referral ask | Milestone 4 |
| #5–#7 | Missed calls, front-desk coaching, ad copy | Milestone 5 (placeholders) |

The human version of every workflow is in [docs/SOPs.md](docs/SOPs.md). Write or fix the SOP
before changing the automation.

## Run it

Needs Node 22.

```bash
cd clinic-platform
npm install
npm run dev            # http://localhost:3000
```

- `/`: the active clinic (default: dental demo)
- `/demo/dental` and `/demo/medspa`: the two demos (404 when a live clinic is active)
- `POST /api/leads`: save a booking request and confirm it (fields in `src/lib/leads/input.ts`)
- `GET|POST /api/webhooks/whatsapp`: Meta's webhook (receipts, button taps, STOP)
- `/agency`: the agency hub (needs `AGENCY_PIN`, see below)

## Agency hub (/agency)

Internal pages for the agency team, never linked from a clinic page and never indexed.

1. In Vercel → Settings → Environment Variables, add `AGENCY_PIN` (8 characters or more) on the
   agency's own project only, then redeploy. Without it `/agency` returns 404.
2. Add Neon Postgres from the Vercel Marketplace so clinics and audits are kept. Without a
   database the hub runs in the sandbox with eight made-up **[DEMO DATA]** clinics, and changes
   are lost on redeploy. Tables are created on the next production deploy.
3. Open `/agency`, enter the PIN. A sign-in lasts 12 hours; 5 wrong tries lock that device out for
   15 minutes.

| Page | What it's for | SOP |
|---|---|---|
| Today | Next actions due or overdue, pipeline counts, demo bookings and reply times | 5–7 |
| Clinics | Add one or paste a list, filter, stages with history, checklists, CSV export | 6 |
| Audit | WhatsApp reply timer, call tests, website checks, Google reviews vs 3 nearby, the numbers behind the ₦ estimate | 6 |
| Client report | What the clinic reads: print or save as PDF, or copy as WhatsApp text. Never a public link | 6 |
| Playbook | `docs/SOPs.md` as of this deploy, plus the checklists | all |
| Demo | QR codes for the demo pages, live log, simulated button taps, a real test send, setup status, sandbox reset | 7 |

The ₦ estimates come only from the numbers on each audit (shown in full on the report). They
start as **[DEMO DATA]** placeholders: set your own in an audit and press **Use as default**.

## Swap in a clinic (co-build)

1. Copy `src/config/clients/demo-dental.ts` to `src/config/clients/<clinic-id>.ts`.
2. Replace every value marked `[DEMO DATA]`, set `mode: "live"`.
3. Add it to `src/config/clients/index.ts`.
4. Run `CLIENT_ID=<clinic-id> npm run dev` to preview; set `CLIENT_ID` on Vercel to go live.

The shape of a clinic (locale `NG | US`, currency `NGN | USD`, primary channel
`whatsapp | sms`, colours, services, hours, voucher, FAQs) is defined and checked in
`src/config/client.config.ts`. A mistake in a clinic file stops the build with the exact field,
so a broken page never goes live. Full call script: SOP 5 in [docs/SOPs.md](docs/SOPs.md).

**Look:** a dark frame (headline, footer, booking bar) around warm cream cards, with one
highlight colour for pills and main buttons, set per clinic in `theme`. Every text colour is
checked against what it sits on (WCAG AA, 4.5:1) and form borders against the card (3:1), so a
colour swap on a co-build call can't make the page hard to read: the build fails and names the
colour pair.

**Photos:** `clinic.heroImage` is the large photo at the top, and each treatment can have an
`image` for its card, the photo strip and the booking thumbnail. The two demos use free Pexels
photos as **[DEMO DATA]** (credits in [docs/demo-photo-credits.md](docs/demo-photo-credits.md));
the build rejects them on any live clinic, which must use its own photos. Text never sits on a
photo, so contrast stays checkable. Without photos, the page uses the dark frame and cream cards.

## Environment variables

All optional; see [.env.example](.env.example). `CLIENT_ID` picks the clinic. `DATABASE_URL`
switches bookings from the in-memory sandbox to Postgres. `WHATSAPP_*` and `RESEND_*` switch on
real messages: step-by-step setup, including the exact template to submit to Meta, is in
[docs/whatsapp-templates.md](docs/whatsapp-templates.md).

## Deploy on Vercel

1. Import the GitHub repo in Vercel and set **Root Directory** to `clinic-platform`.
2. Framework preset: Next.js (detected). No other build settings are needed.
3. Optional: add `CLIENT_ID`, and add Neon Postgres from the Vercel Marketplace (it sets
   `DATABASE_URL`). Production deploys create or update the tables before the build
   (`scripts/migrate-on-build.mjs`); preview deploys never touch the database.

One Vercel project per clinic, all from this repo, each with its own `CLIENT_ID`. Functions run
in London (`lhr1`, set in `vercel.json`), the closest region to Abuja and to Meta's API.

## Checks

```bash
npm run typecheck    # TypeScript
npm run lint         # ESLint
npm run check:copy   # copy guard (also runs before every build)
npm run check:design # design guard, unslop rules (also runs before every build)
npm test             # unit and API tests (Node test runner)
npm run build        # production build; every page must prerender as static
npm run check        # all of the above except build
```

**Design guard and unslop:** the page was polished with the
[unslop](https://github.com/heydamir/unslop) skill by Damir Sokolovsky (@heydamir, CC BY 4.0),
installed at `.claude/skills/unslop` in this repo; ask Claude to "unslop" a screen to run it.
`check:design` keeps its rules in force: no weights above 600, no squeezed letters under 40px,
spacing on a 4px grid, no hover zoom, `transition-all`, looping animation, gradients or emoji.

**Copy guard:** patient-facing text must sell outcomes, not technology. `check:copy` fails if
any page text or clinic config says "AI", "agent", "chatbot", "bot", "dashboard", "automation"
and similar. Internal `/agency` pages are exempt; the client audit report
(`src/components/audit/`) and the findings text (`src/lib/agency/leaks.ts`) are checked.

## Structure

```
src/
  app/
    page.tsx                  active clinic
    demo/[preset]/page.tsx    /demo/dental, /demo/medspa
    api/leads/route.ts        POST /api/leads
    api/webhooks/whatsapp/    Meta webhook: receipts, button answers, STOP
    agency/                   the hub: login, (hub)/ pages, _components/ (internal only)
    api/agency/               hub API: session, prospects, audits, settings, activity, demo
  proxy.ts                    PIN gate for /agency and /api/agency (404 without AGENCY_PIN)
  components/
    ClinicPage.tsx            the landing page, built from one config
    audit/AuditReport.tsx     the client's leak report (copy-guarded)
    booking/BookingFlow.tsx   3-step booking card (the only client-side form)
    Voucher.tsx, DemoBar.tsx, StickyBookBar.tsx, icons.tsx
  config/
    client.config.ts          clinic shape, validation, active clinic (CLIENT_ID)
    clients/                  one file per clinic ([DEMO DATA] presets included)
  lib/
    leads/                    input schema, submit logic, sandbox + Postgres stores
    agency/                   hub data: stores, sign-in, ₦ leak model, checklists, CSV
    messaging/                templates (every message's wording), WhatsApp, Resend, webhook
    db/                       Drizzle schema and connection
    schedule.ts phone.ts money.ts whatsapp.ts theme.ts
drizzle/                      SQL migrations (npm run db:generate after schema changes)
scripts/check-copy.mjs        copy guard
tests/                        node:test suites
docs/SOPs.md                  human SOPs for every workflow
docs/whatsapp-templates.md    Meta template, webhook and Resend setup
```

## Notes

- **Speed:** every page is prerendered (`ensureStatic = "navigation"` in the root layout makes
  the build fail if a page becomes dynamic). Demo photos load lazily below the fold. The font has a size-matched fallback so text doesn't shift while it loads.
- **Privacy:** the booking card asks for explicit consent to be messaged (NDPA 2023 /
  WhatsApp opt-in). Logs never contain names or numbers.
- **Spam:** a hidden form field and a 2-second minimum fill time quietly drop bot submissions.
  One device can send five requests an hour; one number gets at most one confirmation every 10
  minutes and three a day, so the form can't be used to flood someone's WhatsApp.
- **Sandbox storage** is per server instance and resets on redeploy. Use `DATABASE_URL` for
  any real clinic.
