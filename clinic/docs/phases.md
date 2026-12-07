# Phases

Built in the order the "bucket" leaks: stop losing the patients you already get before
paying for more. Each phase ships behind its own tests and visual checks, and ends with a
review before the next starts.

| Phase | Bucket | Outcome for the clinic | Done when |
|---|---|---|---|
| 0 | Foundations | Safe base to build on | ✅ see below |
| 1 | (a) Booking | A patient books from a phone in under a minute and gets an instant text confirmation | Real slots from staff-set hours; booked → confirmed text through the gate; change/cancel link; e2e on phone; staff sign-in |
| 2 | (b) Reactivation | Past patients come back | Due-for-visit list; consent-checked, capped, quiet-hours-aware invites; replies land with staff; bookings attributed |
| 3 | (c) Reviews & referrals | More reviews, more word of mouth | One review link for everyone (no gating); low score → manager alert; simple thank-you referral |
| 4 | (d) Speed-to-lead | New inquiries answered in minutes | Web inquiry → instant reply + staff task; first-reply time tracked |
| 5 | (e) Missed calls + front desk | No missed call goes unanswered | Missed call → text-back within a minute; "Call back now" queue; outcomes logged |
| 6 | (f) Paid acquisition | Spend only where it books patients | Source captured at first touch; cost per booked patient by channel |

## Phase 0 — foundations (this phase)
- Next.js 16 app in `clinic/`, TypeScript strict, Biome, Vitest, Playwright, lefthook.
- Postgres schema for clinics, staff, contacts, consent ledger, suppressions, outbound
  messages, events, audit log; RLS on every table; tenant helpers; migrations committed.
- The send gate: consent per purpose, STOP, quiet hours in the recipient's zone, caps,
  marketing gap, dedupe, kill switches, re-check on dispatch. Dev provider only.
- Design tokens, UI parts, `/kit`; `/dev/outbox` replaying a synthetic day through the gate.
- `/api/health` (database, queue, config). CI, secret scan, Claude Code hooks and skills.

**Not in Phase 0:** sign-in, real booking, a real SMS/email provider, any patient page.
