---
name: send-safety
description: Rules for anything that sends or schedules a text or email to a patient or lead in the clinic app (confirmations, reminders, reactivation, review requests, missed-call replies). Use before adding a message kind, a campaign, a sequence, a provider, or any code path that ends in a send.
---

# Send safety

One path to a patient's phone: `createGate(...).send()` in `src/modules/messaging/gate.ts`.
Nothing else imports a provider (`tests/unit/architecture.test.ts` enforces it).

## What the gate already guarantees — don't rebuild it
Checked in order, per message, inside a per-contact lock (`policy.ts`):
paused (clinic or global `SENDING_PAUSED`) → no address → opted out (STOP) → no consent for
this purpose → contact daily cap → marketing gap / clinic daily marketing cap → quiet hours
in the *recipient's* time zone. Replies to something the person just did (booking, inquiry,
missed call) may go out at night if sent within 15 minutes. Deferred messages are re-checked
when due (`dispatchDue`), so a STOP at 11pm cancels the 9am send. A `dedupeKey` makes one
logical message exist at most once.

## Adding a message kind
1. Add it to `MESSAGE_KINDS`/`KIND_RULES` in `kinds.ts` with its consent purpose
   (`service`, `feedback`, `marketing`) and whether it is a direct response.
   Reminders and confirmations are `service`; review requests are `feedback`;
   anything promotional or "we miss you" is `marketing`.
2. Give every send a stable `dedupeKey` built from the thing it is about
   (`reminder:<appointmentId>:24h`), never from the time of sending.
3. Body: starts with the clinic's short name, one segment where possible (`smsInfo()`),
   marketing ends with "Reply STOP to opt out". See the patient-copy skill.
4. Tests in `tests/integration/gate.test.ts`: sends when allowed, blocked without consent,
   held in quiet hours, deduped on retry.

## Never
- Send from a loop without the gate, or "just for testing" with a real provider.
- Treat an inbound reply as marketing consent. Consent is recorded with method and evidence
  (`recordConsent`), and the ledger is append-only.
- Gate review requests on happy patients only (review gating breaks Google's rules): every
  patient gets the same review link; low scores *also* alert a manager.
- Reward reviews or referrals with money or discounts unless the clinic has confirmed local
  rules allow it. Default referral reward is a thank-you.
- Assume one country's rules (10DLC, TCPA, CASL, GDPR). Keep jurisdiction specifics in
  provider config and `docs/compliance.md`, not in the gate.
