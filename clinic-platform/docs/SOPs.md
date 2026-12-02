# Standard Operating Procedures

**Systemize before you automate.** Each SOP below is written so a front-desk person can do the
job by hand, today, with a phone and WhatsApp Business. The software built in later milestones
follows these same steps. If a step is wrong here, it will be wrong when automated, so fix the
SOP first.

| SOP | Fixes this leak | Done by hand by | Automated in |
|---|---|---|---|
| [1. New booking request](#sop-1-new-booking-request-ai-employee-1) | Visitors leave because booking is slow or confusing | Front desk | Milestone 1 (capture), Milestone 2 (reply) |
| [2. Reply to every new lead within 5 minutes](#sop-2-reply-to-every-new-lead-within-5-minutes-ai-employee-4) | Leads go cold while waiting for a call back | Front desk | Milestone 2 |
| [3. Recall, reminders and no-shows](#sop-3-recall-reminders-and-no-shows-ai-employee-2) | Past patients drift away; empty chairs from no-shows | Front desk / manager | Milestone 4 |
| [4. Google review, then referral](#sop-4-google-review-then-referral-ai-employee-3) | Few reviews; happy patients never asked to refer | Front desk | Milestone 4 |
| [5. Co-build swap](#sop-5-co-build-swap-agency) | Demo → clinic's own page, without rewriting code | Agency | Milestone 1 (config), Milestone 3 (live preview) |

The four clinic SOPs work as one system: the booking (1) creates the patient record that the
reply (2), recall (3) and review/referral (4) steps all use. A referral (4) arrives as a new
booking (1), and the loop repeats.

**Rules that apply to every SOP**

- **Consent first (NDPA 2023).** Only message patients who ticked "Message me on WhatsApp about
  this booking" or who gave consent at the clinic. Record when and how they agreed.
- **STOP means stop.** If a patient replies STOP, "unsubscribe" or similar, mark them *Do not
  contact* the same day and never message them again.
- **Plain words, real outcomes.** Never say "AI", "bot", "automated" or "system" to a patient.
  Say what happens: "We'll confirm your time on WhatsApp."
- **WhatsApp Business labels** (set these up once): `New lead`, `Confirmed`, `Visited`,
  `Review sent`, `Referral sent`, `Recall due`, `No-show`, `Do not contact`.

---

## SOP 1: New booking request (AI Employee #1)

**Purpose:** a visitor books in three taps (treatment → day and time → name and WhatsApp
number) instead of calling or giving up.

**Trigger:** a request arrives from the website booking card (it lands in the leads list), or a
patient sends a booking message on WhatsApp, Instagram or by phone.

**Owner:** front desk. Back-up: clinic manager.

**Target:** every request is in the leads list within 1 minute of arriving.

**Steps**

1. Open the request. Check you have: treatment, preferred day, morning/afternoon/evening, name,
   WhatsApp number and consent.
2. If it came by phone or DM, add it to the leads list yourself with the same fields and
   `source` = phone / instagram / walk-in.
3. If the treatment is the voucher treatment, note the voucher code (e.g. SMILE10) so the
   discount is applied at the visit.
4. Label the WhatsApp chat `New lead`.
5. Go straight to SOP 2 and reply.

**Done when:** the request is in the leads list with all fields, labelled `New lead`, and SOP 2
has started.

**Watch-outs:** a number that doesn't have WhatsApp: call it once, then send an SMS. Duplicate
requests from the same number: keep the newest and reply once.

---

## SOP 2: Reply to every new lead within 5 minutes (AI Employee #4)

**Purpose:** the clinic that replies first usually gets the booking. A reply inside 5 minutes
turns many more enquiries into visits than a reply the next day.

**Trigger:** any new lead from SOP 1.

**Owner:** front desk. The first confirmation now goes out by itself within seconds, 24/7
(Milestone 2). The front desk still owns everything after it: offering exact times, booking
the slot and chasing quiet leads.

**Target:** first reply (the instant confirmation) in seconds; a front-desk reply with exact
times within 5 minutes during opening hours. Both times are logged.

**What now happens on its own (check it, don't redo it)**

- The patient gets WhatsApp message A1 straight after booking, with three buttons:
  **Prices**, **Location** and **Change time**. Tapping a button sends back the matching answer
  from the clinic's details. Nothing else is answered on its own: any typed question waits for
  the front desk.
- The front desk gets a new-booking email with the patient's details, the reference and a
  one-tap link to reply on WhatsApp. If the email says the confirmation **didn't go out**,
  send template A by hand straight away.
- A patient who replies **STOP** is never messaged again. The page and the email both say so.
- Response times are logged for every booking: when the request arrived, when the
  confirmation was sent, and the seconds in between.

**Steps (front desk)**

1. When the new-booking email arrives, open the WhatsApp chat (the link in the email).
2. If the confirmation didn't go out, send template A first.
3. Offer two exact times inside the window they picked (e.g. 9:30am or 11am).
4. When they choose, put it in the appointment book and send template B. Label `Confirmed`.
5. Answer typed questions yourself (HMO, payment), using the FAQ answers on the website.
6. If no reply after 2 hours, send template C once. If still nothing after 24 hours, send
   template D once, then stop and mark the lead `lost` (it moves to recall in SOP 3).
7. Never message anyone who replied STOP.

**Templates**

> **A1. Instant confirmation (sent on its own, exact text approved by Meta)**
> Hi {first_name}, {clinic_name} has your booking request for {treatment} on {day and time}.
> We'll message you here to confirm the exact time. Your reference is {reference}.
> Reply STOP to opt out.
> Buttons: Prices · Location · Change time

> **A. Confirmation by hand (only if A1 didn't go out)**
> Hi {first_name}, thanks for booking with {clinic_name}. We have your request for
> {treatment} on {day}, {window}. Which time suits you best: {time_1} or {time_2}?
> Your reference is {reference}.

> **B. Booked**
> You're booked for {treatment} on {day} at {time} at {clinic_name}, {address}.
> Directions: {maps_link}. Reply here if you need to change anything.

> **C. Gentle nudge (2 hours)**
> Hi {first_name}, just checking you saw our message. Shall I keep {time_1} for you?

> **D. Last try (24 hours)**
> Hi {first_name}, we'd still love to see you for {treatment}. Reply with a day that suits
> and we'll sort the rest.

**What gets logged:** the request time, the confirmation time and the seconds between are
recorded for every booking (shown in the agency hub from Milestone 3). The front desk logs
who offered the exact times and the outcome (booked / lost).

**Done when:** the lead is `Confirmed` with a time in the book, or marked `lost` after template D.

---

## SOP 3: Recall, reminders and no-shows (AI Employee #2)

**Purpose:** fill the diary from patients the clinic already has, cut no-shows, and win back
people who enquired but never came.

**Trigger:** a daily 10-minute check, every morning before opening.

**Owner:** front desk. Manager reviews the numbers weekly.

**Steps (daily)**

1. **Reminders.** For every appointment tomorrow, send template E. For today's appointments,
   send template F 2 hours before.
2. **No-shows.** For anyone who missed today's appointment, send template G the same afternoon.
   Label `No-show`. If no reply in 2 days, move them to recall.
3. **Recall due.** Find patients whose last visit for a repeat treatment is due:
   - Dental check-up, scale and polish: **6 months** after the last one.
   - Med spa facials: **4–6 weeks**. Laser and peel courses: the next session date in their plan.
   Send template H. Label `Recall due`.
4. **Old leads.** Find leads marked `lost` 14 and 60 days ago. Send template I once at each.
5. **Inactive patients.** Once a month, find patients with no visit in 12 months and send
   template J with the current voucher.
6. Never send more than **one** recall message per patient per week. Skip anyone labelled
   `Do not contact`.

**Templates**

> **E. Reminder (day before)**
> Hi {first_name}, a reminder that you're booked at {clinic_name} tomorrow at {time} for
> {treatment}. Reply 1 to confirm or 2 to change the time.

> **F. Reminder (2 hours before)**
> See you at {time} today, {first_name}! {clinic_name}, {address}. {maps_link}

> **G. No-show reschedule**
> Hi {first_name}, we missed you today. No problem, these things happen. Would {day_1} or
> {day_2} work instead?

> **H. Recall**
> Hi {first_name}, it's been about {interval} since your last {treatment} at {clinic_name}.
> Shall we book your next one? Reply with a day that suits.

> **I. Old lead**
> Hi {first_name}, you asked about {treatment} a while ago. We have times this week if you'd
> still like to come in. Want me to hold one for you?

> **J. Win-back**
> Hi {first_name}, we haven't seen you at {clinic_name} for a while. This month: {voucher}.
> Reply YES and we'll find you a time.

**What to log:** messages sent per type, replies, bookings made, no-shows this week.

**Done when:** every reminder, no-show, recall and old-lead message due today has been sent
once, or skipped for consent reasons.

---

## SOP 4: Google review, then referral (AI Employee #3)

**Purpose:** more Google reviews (patients choose clinics on reviews) and more friend/family
referrals (the cheapest new patients).

**Trigger:** the patient's visit is marked complete.

**Owner:** front desk.

**Important: no review gating.** Send the review link to **every** patient after their visit,
not only the ones you expect to be happy. Google's policy forbids filtering who gets asked.
The referral ask (step 3) goes only to patients who are clearly happy.

**Steps**

1. **Within 2 hours of the visit**, send template K with the clinic's direct Google review link.
   Label `Review sent`.
2. If the patient replies with a complaint, pass it to the manager **the same day** to call them.
   Do not send the referral message.
3. If the patient leaves a review, or replies positively ("thank you", "great service"), send
   template L within 24 hours. Label `Referral sent`.
4. When a referred friend books, record `source = referral` and the referrer's name. Thank the
   referrer (template M) once the friend has visited.
5. If no review after 3 days, send **one** reminder (template K2). Never more than one.

**Templates**

> **K. Review request**
> Thanks for visiting {clinic_name} today, {first_name}! If you have a minute, a quick
> Google review helps other people in Abuja find us: {review_link}

> **K2. Review reminder (once, day 3)**
> Hi {first_name}, if you didn't get a chance yet, here's the link to share how your visit
> went: {review_link}. Thank you!

> **L. Referral ask (happy patients only)**
> Thank you so much, {first_name}! If a friend or family member needs {category_noun}, send
> them this link and you'll both get {referral_reward}: {booking_link}

> **M. Referral thank-you**
> {first_name}, your friend {friend_first_name} came in today. Thank you for recommending us!
> Your {referral_reward} is ready for your next visit.

**Finding the clinic's direct review link:** Google Business Profile → *Read reviews* →
*Get more reviews* → copy the short link (looks like `g.page/r/…/review`).

**What to log:** review requests sent, reviews received (count on Google weekly), referral asks
sent, referral bookings.

**Done when:** the review link has been sent, and the referral ask sent if the patient was happy.

---

## SOP 5: Co-build swap (agency)

**Purpose:** turn the generic demo into the clinic's own booking page on one or two short
Google Meet calls, without rewriting code. Everything clinic-specific lives in one file.

**Before the call (ask the manager to send on WhatsApp)**

- Logo (SVG or PNG), clinic name as patients know it, area and full address
- Their own photos (no stock): one for the top of the page (reception, a treatment room or a
  real patient who agreed in writing) and one per treatment, portrait, at least 900 px wide
- WhatsApp Business number and main phone number
- Services with prices (and which are "from" prices) and how long each takes
- Opening hours for each day
- The offer they want at the top (e.g. "₦10,000 off your first scale and polish") and its end date
- Their Google review link (see SOP 4) and current Google rating and review count
- Who handles privacy requests (name or email)
- 5 common patient questions and their answers (HMO, payment, parking, rescheduling)

**During the call (share your screen)**

1. Show the generic demo at `/` (dental) or `/demo/medspa`. Book a test visit on your phone so
   the manager sees the patient's side.
2. Copy `src/config/clients/demo-dental.ts` (or `demo-medspa.ts`) to
   `src/config/clients/<clinic-id>.ts`. Use a short id like `bright-smile-wuse`.
3. Replace every line marked `[DEMO DATA]` with their details, together, on screen. Pick their
   brand colours with them. Put their photos in `public/clients/<clinic-id>/` and point
   `heroImage` and each treatment's `image` at them. Set `mode: "live"`; the build refuses
   the demo photos on a live page.
4. Register the file in `src/config/clients/index.ts`.
5. Preview it locally with `CLIENT_ID=<clinic-id> npm run dev` and walk through a booking.
   If something is wrong, the build tells you exactly which line.

**After the call**

1. Create a Vercel project for the clinic from this repo (Root Directory `clinic-platform`) and
   set `CLIENT_ID=<clinic-id>`. Add `DATABASE_URL` so bookings are stored permanently.
2. Run `npm run db:migrate` once against their database.
3. Book a test visit with your own phone on the live link. Check it appears in the leads list.
4. Agree the handoff terms (one-off build fee and/or monthly maintenance) and record them in the
   agency tracker (Milestone 3).
5. Train the front desk on SOPs 1–4 (30 minutes), and leave them this document.

**Done when:** the clinic's own page is live on its link, a test booking arrived, and the front
desk has walked through SOPs 1–4.

---

## Phase 2 SOPs (write before building)

Write these by hand first, the same way, before Milestone 5 builds anything:

- **#5 Missed calls:** what the front desk does when a call is missed (call back within 10
  minutes, then WhatsApp template).
- **#6 Front-desk coaching:** the call and chat script the best receptionist uses, and the
  weekly 15-minute review of three real conversations.
- **#7 Ads and offers:** how the clinic picks one offer a month, writes it in plain words a
  12-year-old understands, and checks what nearby competitors offer.
