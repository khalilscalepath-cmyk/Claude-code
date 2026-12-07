# Compliance notes

Working notes, not legal advice. Before a real clinic sends a real message, its owner (and
their counsel) confirm the rules for their country and state, and we record the answers
in `decisions/`.

## What the software enforces everywhere (the gate)
- **Consent by purpose.** `service` (confirmations, reminders, changes), `feedback`
  (review requests), `marketing` (reactivation, offers). Each is granted or revoked on its
  own, recorded with method, evidence, who and when. The ledger is append-only.
- **Opt-out.** STOP (and equivalents, Phase 1) suppresses the address for every purpose
  immediately, including messages already held for later.
- **Quiet hours** in the recipient's own time zone (default 9:00–20:00, per clinic).
  Only a direct reply to something the person just did may go out within 15 minutes.
- **Frequency.** Per-contact daily cap, minimum gap between marketing messages, clinic-wide
  daily marketing cap.
- **Dedupe.** One logical message exists at most once.
- **Kill switches.** Per-clinic pause and a global `SENDING_PAUSED`.
- **Identification.** Every text starts with the clinic's name; marketing says how to opt out.

## Deliberately not assumed
- No country-specific registration (e.g. US 10DLC, toll-free verification) is built into the
  gate; it belongs to the provider adapter and the clinic's setup.
- No assumption that an inbound text, a booking or a past visit equals marketing consent.

## Health information
- Contact details plus "is a patient of this clinic" are sensitive. Texts never name a
  condition or treatment beyond the visit type the patient chose ("cleaning"), because
  lock screens are public.
- Before real patient data: a signed BAA (US) or data-processing agreement with the
  hosting, database and messaging providers; encryption at rest; access by role; audit log.
- Logs redact phone numbers, emails and secret-looking values; message bodies are not logged.

## Reviews and referrals
- Every patient gets the same review link. No asking only happy patients (review gating),
  no incentives for reviews. A low private score also alerts a manager — it doesn't replace
  the public link.
- Referral rewards default to a thank-you. Money, discounts or gifts only where the clinic
  confirms local health-care and advertising rules allow it.

## Open questions for the first real clinic
1. Country/state, and which messaging provider and sender type.
2. Exact consent wording on the booking form, per purpose.
3. Data retention period for contacts who never book.
4. Who at the clinic receives low-score alerts.
