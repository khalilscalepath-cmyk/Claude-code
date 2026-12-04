# Clinic Growth Platform

A booking page and patient follow-up system for private dental clinics and med spas, built to
launch in Abuja and later serve US/UK clinics and multi-location groups. One codebase serves any
clinic: everything clinic-specific lives in a single config file.

**Milestone 1:** the mobile booking page with the top offer, a Dental /
Med spa demo switcher and the one-question-at-a-time booking card. Each request is saved and
confirmed on WhatsApp within seconds, with Prices / Location / Change time buttons that answer
themselves, and the front desk gets an email. It runs with **zero API keys** in Demo/Sandbox
mode: the page shows the exact message a patient would get, and nothing is sent.

**Milestone 3** adds the agency hub at `/agency`, behind a PIN: a tracker for the clinics you're
talking to, a leak audit that turns a mystery-shop test into a ₦-a-month estimate and a client
report, the SOP checklists, and controls for running the live demo on a sales call.

**Milestone 4** adds the clinic's front-desk screen at `/desk`, behind its own PIN: five numbers
for the month and today's bookings, each with one button. **Confirm** sends the booked message
and queues the day-before reminder; **Visit completed** sends the thank-you with the Google
review button a minute later (every patient, no gating), then a referral link if they say it was
great, one review reminder on day 3, and a recall when their next visit is due (only if they
ticked the reminders box). **Didn't come** offers two new days. A daily run sends what's due.

**Milestone 5 (this version)** makes it safe to hand to a paying clinic: security headers, size
and same-site checks on every write, error pages with a short code instead of a stack trace, and
logs that can't print a name or number. A busy WhatsApp send is tried 3 more times; a booking
sent twice gives back the same reference; two front-desk devices can't do the same thing twice.
The agency hub gets **Sources** (bookings by where they came from). Phase 2 (missed calls, call
notes, ad tracking) is written up as SOPs and switched off in code.

| Employee | What it does | Status |
|---|---|---|
| #1 Booking page | Fast mobile page, voucher, 3-step booking | ✅ Milestone 1 |
| #4 Instant reply | WhatsApp confirmation in seconds, button answers, front-desk email, response time logged | ✅ Milestone 2 |
| Agency hub | `/agency`: clinic tracker, leak audit and report, checklists, live demo controls | ✅ Milestone 3 |
| #2 Recall | `/desk` front desk, booked and day-before messages, missed-visit reschedule, daily `/api/cron/reactivate` recall | ✅ Milestone 4 |
| #3 Reviews → referrals | Visit completed → thank-you with tracked review link, referral link, day-3 reminder; `/api/webhooks/visit-completed` | ✅ Milestone 4 |
| Hardening | Security headers, request checks, retries, duplicate guard, two-device safety, `/api/health` | ✅ Milestone 5 |
| Sources | `/agency/sources`: bookings, confirmed and visits by source and campaign | ✅ Milestone 5 |
| #5–#7 | Missed calls, call notes and closing coach, ad tracking | Phase 2: SOPs 8 to 10 by hand today, switched off in code |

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
- `/desk`: the clinic's front-desk screen (needs `DESK_PIN`, see below)
- `GET /api/cron/reactivate`: the daily messages (Vercel calls it with `CRON_SECRET`)
- `POST /api/webhooks/visit-completed`: a clinic's own system marks a visit done (`VISIT_WEBHOOK_SECRET`)
- `/r/<code>`: the tracked Google review link inside the thank-you message
- `GET /api/health`: `{ ok, version, database }` for an uptime monitor, nothing else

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
| Sources | Bookings this month or last, per clinic, by source and campaign (from the `utm_` tags on the link), with how many were confirmed and came in | 10 |
| Demo | QR codes for the demo pages, live log, simulated button taps, a real test send, the front desk and a by-hand daily run, setup status, reset (with a database: the demo clinics' bookings and messages only) | 7 |

The ₦ estimates come only from the numbers on each audit (shown in full on the report). They
start as **[DEMO DATA]** placeholders: set your own in an audit and press **Use as default**.

## Front desk (/desk)

The one screen the clinic's team uses (SOPs 2 to 4). Works on a phone, a tablet at reception or
a desktop, in the clinic's own colours.

1. In Vercel add `DESK_PIN` (8 characters or more; not the agency PIN) and `CRON_SECRET` (16 or
   more), then redeploy. Without `DESK_PIN`, `/desk` returns 404. On the demo site, the agency
   PIN also opens it, with made-up **[DEMO DATA]** patients who are never messaged.
2. Each phone or tablet signs in once and stays signed in for 7 days. 5 wrong tries lock it out
   for 15 minutes. Changing the PIN signs every device out.
3. Submit the six templates in [docs/whatsapp-templates.md](docs/whatsapp-templates.md) to Meta.
   Until they're approved (or without WhatsApp keys), messages are recorded, not sent.

| On the screen | What it does |
|---|---|
| Five numbers | Bookings this month (vs the same days last month), reply speed, confirmed appointments, past patients recalled (and booked again), review requests sent (and opened) |
| Today | New requests first (**Confirm**: pick a time, the booked message goes), then today's visits (**Visit completed**, or the menu: Didn't come, Change time, Cancel) |
| Coming up / Recent | The next 30 days, and the last 7 days with what was sent |
| Add a visit | For bookings by phone, Instagram or in person, with the patient's yes to messages ticked at the desk |

Every row has tap-to-call and WhatsApp. The list refreshes every 30 seconds and marks new
requests. **Undo** is there for one minute after Visit completed or Didn't come; nothing is sent
until it's gone. No messages between 8pm and 8am clinic time.

**When a message doesn't go through:** if WhatsApp is busy, the system tries again 3 more times
over about 30 minutes (while `/desk` is open, or at the daily run). If WhatsApp says no for good,
or the tries run out, the row shows **WhatsApp didn't go through. Call them.** If the front desk
confirms the patient before a retry, the retry is dropped. If two devices tap on the same row,
the second gets **Already done on another device** and the list refreshes; nothing happens twice.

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

See [.env.example](.env.example). Add them in Vercel → Settings → Environment Variables, never in
a committed file. `CLIENT_ID` picks the clinic. `WHATSAPP_*` and `RESEND_*` switch on real
messages: step-by-step setup, including the exact templates to submit to Meta, is in
[docs/whatsapp-templates.md](docs/whatsapp-templates.md). `DESK_PIN`, `CRON_SECRET` and
`VISIT_WEBHOOK_SECRET` switch on the front desk, the daily run and the visit-completed link.

| Variable | Needed | Why |
|---|---|---|
| `DATABASE_URL` | **Required for a live clinic** | A production build of a `mode: "live"` clinic stops without it, so bookings can't land in the sandbox and vanish on redeploy. Demos run without it |
| `IP_HASH_SALT` | Recommended, 32+ random characters | Keys the per-device booking limit without storing IP addresses |
| `AGENCY_SESSION_SECRET` | Recommended, 32+ random characters | Mixed into hub sign-ins, so a copied cookie can't be used to test PIN guesses |
| `DESK_SESSION_SECRET` | Recommended, 32+ random characters | The same for front-desk sign-ins |
| `MISSED_CALL_WEBHOOK_SECRET`, `META_PIXEL_ID`, `META_CONVERSIONS_TOKEN`, `GOOGLE_ADS_CONVERSION_ID` | Not yet | Phase 2 names, documented so nobody invents new ones. Nothing reads them |

Sign-in keys changed in Milestone 5, so every device signs in again once after that deploy.
Changing a PIN or a session secret signs every device out.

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
npm run check:logs   # log guard: no names, numbers or raw errors in logs (also before every build)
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

**Tests:** 257 without a database. Set `TEST_DATABASE_URL` to a throwaway Postgres to also run
the 7 database tests (264). `tests/hardening.test.ts`, `reliability.test.ts` and
`phase2.test.ts` cover Milestone 5; `store-contract.test.ts` also covers the demo clinics'
daily [DEMO DATA] patients and Reset, in both stores.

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
    desk/                     front-desk screen: login, DeskView, _components/ (copy-guarded)
    api/desk/                 desk API: session, overview, bookings (add, confirm, complete…)
    api/cron/reactivate/      the daily run (reminders, review reminders, recalls)
    api/webhooks/visit-completed/  a clinic's own system marks a visit done
    api/health/               uptime check: ok, version, database
    r/[code]/                 tracked review link → the clinic's Google review form
    error.tsx not-found.tsx global-error.tsx   error pages with a short code to quote
  proxy.ts                    PIN gates for /agency and /desk (404 without their PINs)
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
    desk/                     desk sign-in, the five numbers and rows, [DEMO DATA] seed
    followup/                 desk actions (what each tap queues) and the message dispatcher
    messaging/                templates (every message's wording), WhatsApp, Resend, webhook,
                              failures.ts (try again or stop, and when)
    security-headers.ts       CSP and headers (applied in next.config.ts)
    api-guard.ts log.ts       request checks; failure logging with scrubbed text and a code
    phase2.ts                 Phase 2 shapes and the Coming soon list (nothing runs)
    db/                       Drizzle schema and connection
    schedule.ts zoned.ts phone.ts money.ts whatsapp.ts theme.ts
drizzle/                      SQL migrations (npm run db:generate after schema changes)
scripts/check-copy.mjs        copy guard (check-design.mjs, check-logs.mjs: the other guards)
scripts/build-gate.ts         stops a live clinic's production build without DATABASE_URL
tests/                        node:test suites
docs/SOPs.md                  human SOPs for every workflow
docs/whatsapp-templates.md    Meta templates, webhook, Resend, daily run and visit-completed setup
```

## Notes

- **Speed:** every page is prerendered (`ensureStatic = "navigation"` in the root layout makes
  the build fail if a page becomes dynamic). Demo photos load lazily below the fold. The font has a size-matched fallback so text doesn't shift while it loads.
- **Privacy:** the booking card asks for explicit consent to be messaged (NDPA 2023 /
  WhatsApp opt-in), and a second, optional, unticked yes for recall reminders. Logs never
  contain names or numbers.
- **Spam:** a hidden form field and a 2-second minimum fill time quietly drop bot submissions.
  One device can send five requests an hour; one number gets at most one confirmation every 10
  minutes and three a day, so the form can't be used to flood someone's WhatsApp.
- **Sandbox storage** is per server instance and resets on redeploy. Use `DATABASE_URL` for
  any real clinic.
- **Demo clinics with a database:** the [DEMO DATA] front-desk patients are saved too, once per
  clinic per day (the first `/desk` load of a new day swaps in a fresh set). Reset on the Demo
  page deletes only the demo clinics' bookings, messages and queued messages; clinics, audits,
  settings and opt-outs stay. Real clinics run on their own Vercel projects.
- **Security:** every page sends a Content-Security-Policy (scripts from this site only, no
  frames, no third-party hosts), `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy
  and no camera, microphone or location access. Vercel adds HSTS on every domain. Request bodies are JSON only, 16 KB at most. Writes that rely on a sign-in
  cookie are refused from other sites. Every database call gives up after 10 seconds. `/agency`,
  `/desk`, `/api` and `/r/` are kept out of search engines; demo sites aren't indexed at all.
- **Errors:** pages and API answers show a plain sentence and a 6-letter code; the same code is
  in the log line, so a clinic can quote it on the phone.
- **Duplicates:** the same number booking again at the same clinic within 30 minutes (a double
  tap, a dropped connection) gets the first booking back. Nothing new is saved or sent.
- **Phase 2:** each part has a switch in the clinic config that can't be turned on until it's
  built (the build says so). No endpoint, tracking script or key read exists for it yet; a test
  keeps it that way and keeps it off patient pages and the front desk.
