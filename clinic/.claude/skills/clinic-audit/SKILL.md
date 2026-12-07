---
name: clinic-audit
description: Audit a real clinic's patient journey to find where bookings leak before onboarding it — website and booking speed, Google Business Profile, reviews, missed calls, follow-up. Use when given a clinic's name or website to assess, when onboarding a new clinic, or when asked "where is this clinic losing patients?".
---

# Clinic audit

Find the biggest hole in the bucket first, in the order the platform fixes them:
booking → reactivation → reviews/referrals → speed-to-lead → missed calls → paid traffic.
Use only public information; never contact the clinic or its patients during an audit.

## Steps
1. **Booking path (phone).** From Google search to a confirmed time: count taps and fields,
   note any "request an appointment" form that isn't a real booking, and whether a time is
   ever confirmed instantly. Screenshot at 390px.
2. **Speed.** PageSpeed Insights (pagespeed.web.dev) mobile for the home and booking pages:
   LCP, INP, CLS, and the top 2 opportunities.
3. **Google Business Profile.** Category, hours (incl. holidays), booking link, phone,
   photos, Q&A, review count and average, reply rate to reviews, last review date. Note
   anything that breaks Google's guidelines (keyword-stuffed name, review gating).
4. **Reviews.** Last 20: themes in complaints (wait, billing, phones), owner replies.
5. **Phone.** Hours vs. when people call (evenings, Saturdays). Voicemail-only after hours?
6. **Follow-up signals.** Recall/reminder language, newsletter, any reactivation offers.

## Output (one page)
- The single biggest leak, with the evidence and a rough "patients per month" estimate,
  labelled as an estimate with its assumptions.
- Then up to four more, ranked. Each: what we saw → what it costs → what the platform does.
- Plain words; no jargon or hype. Save to `docs/audits/<clinic-slug>.md` (synthetic or public
  data only — no patient details, ever).
