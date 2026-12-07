---
name: patient-copy
description: Write or edit any words a patient or lead will read in the clinic app: page text, buttons, form labels, errors, confirmations, texts and emails. Use whenever patient-facing copy is added or changed, and to review copy for tone.
---

# Patient copy

Calm, plain, specific. The reader is on a phone, maybe in pain, maybe anxious, maybe 70.

## Rules
- Say what happened, then what happens next. "You're booked. We've texted your
  confirmation to •••• 0142."
- Buttons say the outcome: "Book Thursday 9:30", "Text me a link". Never "Submit", "Continue"
  when a more specific label fits, or "Click here".
- Short: one idea per sentence, ≤ 20 words; aim for grade 6 (paste into hemingwayapp.com).
- Use the person's words: "cleaning", "tooth pain", "check-up" — not "hygiene
  appointment", "emergency evaluation", "consultation slot".
- Numbers and times: "Thu, Mar 12 at 9:30 AM", "45 min". Clinic's local time, always.
- Errors: no blame, no codes. What went wrong in their terms, and the way out (including the
  clinic's phone number when the screen can't fix it).
- No hype, no emojis, no exclamation marks. Never describe the product: no "AI", "bot",
  "chatbot", "automated", "smart", "powered by", "seamless", "effortless", "unlock" —
  `tests/unit/architecture.test.ts` fails on these in patient and staff screens.
- Don't promise outcomes ("pain-free", "guaranteed"), don't give medical advice, don't
  mention conditions in texts (the lock screen is public): "your visit", not "your root canal".

## Texts (SMS)
`Cedar Row: You're booked for a cleaning on Thu, Mar 12 at 9:30 AM. Change: <link>`
- Clinic short name first. One segment (160 GSM-7 chars) where possible — check with
  `smsInfo()`; curly quotes and dashes can force UCS-2 (70 chars).
- One link at most. Marketing texts end "Reply STOP to opt out".

## Check before you finish
Read it aloud. Would a front-desk person say it this way on the phone? If not, rewrite.
