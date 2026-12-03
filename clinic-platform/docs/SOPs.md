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
| [5. Co-build swap](#sop-5-co-build-swap-agency) | Demo → clinic's own page, without rewriting code | Agency | Milestone 1 (config), Milestone 3 (checklists) |
| [6. Find and audit a clinic](#sop-6-find-and-audit-a-clinic-agency) | Owners don't know where patients slip away | Agency | Milestone 3 (tracker, audit, report) |
| [7. Sales call with the live demo](#sop-7-sales-call-with-the-live-demo-agency) | Owners hear a pitch instead of feeling the fix | Agency | Milestone 3 (demo controls, checklist) |

The four clinic SOPs work as one system: the booking (1) creates the patient record that the
reply (2), recall (3) and review/referral (4) steps all use. A referral (4) arrives as a new
booking (1), and the loop repeats.

**Rules that apply to every SOP**

- **Consent first (NDPA 2023).** Only message patients who agreed: online by ticking "Message me
  on WhatsApp about this booking", or at the clinic by saying yes (tick "Agreed to messages about
  this visit" on `/desk`). Recall messages about their *next* visit need a second yes: "Also
  remind me when my next check-up is due" online, or "Agreed to reminders" on `/desk`. Record
  when and how they agreed (`/desk` does this for you).
- **STOP means stop.** If a patient replies STOP, "unsubscribe" or similar, mark them *Do not
  contact* the same day and never message them again. A patient who taps **Stop reminders**
  gets no more recall messages, but still hears about bookings they make.
- **Quiet hours.** No message goes out between 8pm and 8am, and no patient gets more than one
  recall or review reminder in a week.
- **Plain words, real outcomes.** Never say "AI", "bot", "automated" or "system" to a patient.
  Say what happens: "We'll confirm your time on WhatsApp."
- **WhatsApp Business labels** (for chats you handle by hand; set these up once): `New lead`,
  `Confirmed`, `Visited`, `Review sent`, `Referral sent`, `Recall due`, `No-show`,
  `Do not contact`. Each booking's state is also shown on `/desk`.

**The front-desk screen (`/desk`).** The clinic's own link with `/desk` at the end, opened with
the PIN the manager sets. It stays signed in for 7 days on that phone or tablet. It shows five
numbers for this month (bookings, reply speed, confirmed appointments, past patients recalled,
review requests sent) and every booking for **Today**, **Coming up** and **Recent**, each with
one main button: **Confirm**, **Visit completed** or **Undo**. SOPs 1 to 4 say when to tap
what.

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
2. If it came by phone, DM or at the front desk, agree a day and time, then add it on `/desk`
   with **Add a visit**: name, WhatsApp number, treatment, day and time, and tick only what the
   patient agreed to ("Agreed to messages about this visit", "Agreed to reminders").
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
4. When they choose, put it in the appointment book and tap **Confirm** on `/desk` with the
   same day and time. Template B goes out by itself.
5. Answer typed questions yourself (HMO, payment), using the FAQ answers on the website.
6. If no reply after 2 hours, send template C once. If still nothing after 24 hours, send
   template D once, then stop and tap **Cancel** on `/desk` (the request is marked `lost`).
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

> **B. Booked (sent on its own when you tap Confirm or Change time)**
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

**Done when:** the booking shows as confirmed on `/desk` with a time in the book, or is marked
`lost` after template D.

---

## SOP 3: Recall, reminders and no-shows (AI Employee #2)

**Purpose:** fill the diary from patients the clinic already has, cut no-shows, and win back
people who enquired but never came.

**Trigger:** the daily messages go out on their own every morning at about 10am. The front desk
checks `/desk` at opening and after each appointment.

**Owner:** front desk. The manager looks at the five numbers on `/desk` once a week.

**What now happens on its own (check it, don't redo it)**

- **Day-before reminder.** Every patient booked for tomorrow gets template E with two buttons:
  **I'll be there** (their row on `/desk` then says so) and **Change time** (they get the
  clinic's change-time answer, and the front desk moves the booking).
- **Missed visit.** One minute after you tap **Didn't come**, the patient gets template G with
  the clinic's next two open days. Tap **Undo** within that minute if you picked the wrong row.
- **Recall.** On the day a patient's next visit is due, they get template H with **Book my
  visit** (a link to pick a time) and **Stop reminders**. The due date is the visit date plus
  the treatment's recall gap from the clinic's settings. Demo gaps:
  - Dental check-up, scale and polish, and children's check-up: **6 months**.
  - Med spa facials, laser hair removal and microneedling: **6 weeks**. Dermaplaning:
    **5 weeks**. Chemical peels: **4 weeks**.
- A recall only goes to patients who ticked the reminders box (online or on `/desk`), haven't
  replied STOP or tapped **Stop reminders**, and haven't booked or visited since.
- Nobody gets more than one recall or review reminder in a week, and nothing goes out between
  8pm and 8am. A message due at night waits for the next morning.
- Running the daily messages twice never sends anything twice.

**Steps (front desk)**

1. **At opening,** open `/desk` and read **Today**. Requests marked **New** need **Confirm**
   (SOP 2).
2. **Same-day reminder.** For today's appointments, send template F by hand 2 hours before.
3. **Change time.** When a patient taps **Change time** or asks to move, agree the new time in
   the chat, then use **Change time** on their row. Template B goes out with the new time.
4. **After each appointment,** tap **Visit completed** (SOP 4 starts on its own) or **Didn't
   come** (template G goes out). If a no-show picks a new day, use **Book again** on their row.
5. **Old leads.** Find requests marked `lost` 14 and 60 days ago. Send template I once at each.
6. **Inactive patients.** Once a month, find patients with no visit in 12 months and send
   template J with the current voucher.
7. Never send anyone more than **one** recall message a week by hand either, and skip anyone
   labelled `Do not contact`.

**Templates** (E, G and H are sent on their own; their exact wording for Meta is in
`docs/whatsapp-templates.md`)

> **E. Reminder (day before, on its own)**
> Hi {first_name}, a reminder that you're booked at {clinic_name} tomorrow at {time} for
> {treatment}. Tap a button below to let us know.
> Buttons: I'll be there · Change time

> **F. Reminder (2 hours before, by hand)**
> See you at {time} today, {first_name}. {clinic_name}, {address}. {maps_link}

> **G. Missed visit (on its own)**
> Hi {first_name}, we missed you at {clinic_name} on {day}. No problem, these things happen.
> Would {day_1} or {day_2} work instead? Reply here and we'll book it.

> **H. Recall (on its own)**
> Hi {first_name}, it's been about {interval} since your last {treatment} at {clinic_name}.
> Would you like to book your next one? Tap below to pick a time that suits.
> Buttons: Book my visit · Stop reminders

> **I. Old lead (by hand)**
> Hi {first_name}, you asked about {treatment} a while ago. We have times this week if you'd
> still like to come in. Want me to hold one for you?

> **J. Win-back (by hand)**
> Hi {first_name}, we haven't seen you at {clinic_name} for a while. This month: {voucher}.
> Reply YES and we'll find you a time.

**What gets logged:** every message sent and why one was skipped (no consent, opted out,
already booked, weekly limit). `/desk` shows confirmed appointments and past patients recalled
this month, with how many booked again.

**Done when:** everyone in **Today** is marked **Visit completed** or **Didn't come**, and
the by-hand messages due today (F, I, J) have been sent once or skipped for consent reasons.

---

## SOP 4: Google review, then referral (AI Employee #3)

**Purpose:** more Google reviews (patients choose clinics on reviews) and more friend/family
referrals (the cheapest new patients).

**Trigger:** the front desk taps **Visit completed** on `/desk` (or the clinic's own booking
system reports the visit through the visit-completed link).

**Owner:** front desk. The manager handles anything that went wrong.

**Important: no review gating.** **Every** patient gets the Google review button after their
visit, whatever they think of it. Google's policy forbids choosing who gets asked. The referral
message goes only to patients who say the visit was great.

**What now happens on its own (check it, don't redo it)**

1. One minute after **Visit completed** (time to tap **Undo**), the patient gets template K
   with three buttons: **It was great**, **Something wasn't right** and **Leave a Google
   review**. The row on `/desk` shows when they open the review link.
2. **It was great:** the referral message L goes straight back, with the patient's own link
   and the clinic's reward. When a friend books through it, the friend's booking shows
   **Referred by {name}** on `/desk`.
3. **Something wasn't right:** the patient is told the manager will call them, and the
   manager gets an email with their name and number. No referral message is sent.
4. **Day 3:** if the patient hasn't opened the review link, one reminder K2 goes out in
   the morning. It skips anyone who said something wasn't right (the manager is already calling
   them). Never more than one.
5. If the patient ticked the reminders box, their recall is set for SOP 3.

**Steps (front desk)**

1. After each visit, tap **Visit completed**. Wrong row? Tap **Undo** within 1 minute and
   nothing is sent.
2. When a "something wasn't right" email arrives, the manager calls the patient **the same
   day**.
3. When a referred friend has visited, send template M to the person who referred them and
   note their reward for their next visit.
4. Once a week, count new reviews on Google and compare with **Review requests sent** on
   `/desk`.

**Templates** (K and K2 are sent on their own; their exact wording for Meta is in
`docs/whatsapp-templates.md`)

> **K. Thank you and review (on its own)**
> Thank you for visiting {clinic_name}, {first_name}. How was your visit? If you have a
> minute, a quick Google review helps other people in {city} find us.
> Buttons: It was great · Something wasn't right · Leave a Google review

> **K2. Review reminder (on its own, once, day 3)**
> Hi {first_name}, if you didn't get a chance yet, here's the link to share how your visit to
> {clinic_name} went. Thank you.
> Button: Leave a Google review

> **L. Referral (on its own, only after "It was great")**
> Thank you, {first_name}. If a friend or family member {needs a dentist / would like a skin
> treatment}, send them your link and you'll both get {referral_reward}: {referral_link}

> **M. Referral thank-you (by hand)**
> {first_name}, your friend {friend_first_name} came in today. Thank you for recommending us.
> Your {referral_reward} is ready for your next visit.

**Finding the clinic's direct review link:** Google Business Profile → *Read reviews* →
*Get more reviews* → copy the short link (looks like `g.page/r/…/review`). It goes in the
clinic's settings file; a live clinic can't be built with the demo link.

**What gets logged:** review requests sent, review links opened, "great" and "wasn't right"
answers, referral messages sent and referred bookings.

**Done when:** every visit today is marked complete, and every "something wasn't right" has a
call from the manager.

---

## SOP 5: Co-build swap (agency)

**Purpose:** turn the generic demo into the clinic's own booking page on one or two short
Google Meet calls, without rewriting code. Everything clinic-specific lives in one file.

**Before the call (ask the manager to send on WhatsApp)**

- Logo (SVG or PNG), clinic name as patients know it, area and full address
- Their own photos (no stock): one for the top of the page (reception, a treatment room or a
  real patient who agreed in writing) and one per treatment, portrait, at least 900 px wide
- WhatsApp Business number and main phone number
- Services with prices (and which are "from" prices), how long each takes, and for repeat
  treatments how soon patients should come back (the recall gap, e.g. 6 months)
- Opening hours for each day
- The offer they want at the top (e.g. "₦10,000 off your first scale and polish") and its end
  date, plus the reward when a patient refers a friend (e.g. "₦5,000 off your next visit")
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
   set `CLIENT_ID=<clinic-id>`. Add `DATABASE_URL` so bookings are stored permanently,
   `DESK_PIN` (8+ characters, for the front desk) and `CRON_SECRET` (16+ characters, so only
   Vercel can start the daily messages).
2. The tables are created on the first production deploy once `DATABASE_URL` is set (or run
   `npm run db:migrate` once against their database).
3. Book a test visit with your own phone on the live link. Check it appears in the leads list.
4. Agree the handoff terms (one-off build fee and/or monthly maintenance) and record them on the
   clinic in `/agency` → Prospects.
5. Train the front desk on SOPs 1–4 (30 minutes): sign in to `/desk` on their phone or
   tablet with them, and walk through Confirm, Visit completed, Undo and Add a visit. Leave
   them this document.
6. Work through the **Go-live** checklist on the clinic in `/agency` (WhatsApp templates from
   `docs/whatsapp-templates.md`, webhook, front-desk email, `/desk` sign-in, daily messages,
   test booking) and move the clinic to **Live**.

**Done when:** the clinic's own page is live on its link, a test booking arrived, and the front
desk has walked through SOPs 1–4.

---

## SOP 6: Find and audit a clinic (agency)

**Purpose:** find private dental clinics and med spas in Abuja that lose patients between the
first message and the visit, and show each owner exactly where, with evidence they can check.

**Trigger:** two prospecting blocks a week (e.g. Monday and Thursday morning, 2 hours each).

**Owner:** agency.

**Target:** 10 new clinics in the tracker and 5 audits sent every week.

**Find**

1. Search Google Maps for "dental clinic", "dentist", "med spa" and "aesthetic clinic" with an
   area: Wuse II, Maitama, Garki, Asokoro, Jabi, Gwarinpa, Utako, Wuse, Lugbe, Kubwa. Do the
   same on Instagram.
2. Add each clinic in `/agency` → Prospects: name, type, area, WhatsApp, phone, Instagram,
   website, Google rating and review count, and where you found it. Paste a list to add many.
3. Start with clinics rated 4.0 or higher with an active Instagram: good care, weak follow-up.

**Audit (about 10 minutes, from your phone, in `/agency` → Audit)**

4. WhatsApp test: in opening hours, send a normal enquiry ("Hello, how much is a scale and
   polish? Can I come this week?"). Tap **Sent enquiry** as you send it and **They replied** when
   the answer arrives. No answer in 24 hours: tap **No reply**. Use your own name, thank them
   when they reply, and never book a slot you won't use.
5. Call test: call once in opening hours (answered, missed, or called back after how many
   minutes) and once after closing (answered or missed).
6. Online checks: can you book on their website from a phone? Do they confirm a booking
   straight away? Do they ask patients for a Google review, and answer the reviews they get?
   Note their Google rating and review count, and the same for the 3 nearest competitors.
7. Recall: do they remind patients when a check-up is due? Ask, or leave it as unknown.
8. Set the clinic's numbers (enquiries a month, value of a first visit) to fit its size. The ₦
   figures are estimates and the report says so.

**Send**

9. Open the report and check every line is true and specific. Print it to PDF or copy it for
   WhatsApp, and send it to the owner or manager with one line: "We tested how quickly
   {clinic} answers new patients. Here is what we found and what it may be costing you."
10. Move the clinic to **Audit sent** and set the next action "Follow up" for 2 days later.

**Done when:** the clinic is in the tracker with a saved audit, the report is sent, and the next
action has a date.

**Watch-outs:** reports are private: never post one publicly or show it to another clinic. If a
clinic asks not to be contacted, move it to **Lost** with the reason "Do not contact" and stop.

---

## SOP 7: Sales call with the live demo (agency)

**Purpose:** in 20 minutes, show the owner their biggest leak, let them feel the fix on their
own phone, and agree the co-build call.

**Trigger:** the owner replies to the audit or agrees to meet (stage **Call booked**).

**Owner:** agency.

**Before the call**

1. Open `/agency` → Demo and check the setup status. With WhatsApp keys set, a test booking
   reaches your phone for real; without them the page shows the message preview.
2. Re-read the clinic's audit and have the report open.
3. Pick the demo that matches the clinic: dental or med spa.

**During the call (tick the Discovery call checklist on the clinic as you go)**

1. Ask how new patients reach the clinic today, who answers WhatsApp and how fast, and what
   happens after hours.
2. Ask how many new patients come each month and what a first visit is worth. Update the
   audit's numbers with their answers.
3. Show the audit: the biggest leak first, with its evidence.
4. Live demo: the owner scans the QR code and books a visit on their own phone, then taps
   **Prices** on the confirmation to see the answer arrive.
5. Show the front-desk side: the new-booking email, then `/desk` with the five numbers. Tap
   **Visit completed** on a booking and show the thank-you message with the review button.
6. Explain the co-build: one or two short calls, and their own page goes live with their
   photos, prices and offer.
7. Agree the price (setup fee and monthly fee) and book the co-build call. Send the "before
   the call" list from SOP 5 on WhatsApp.

**After the call**

1. Record the outcome on the clinic: **Co-build booked** with the deal amounts, **Lost** with
   the reason, or a new dated next action.

**Words to use:** "instant replies", "your booking page", "the front desk gets an email". Never
say "AI", "bot", "agent", "automation" or "dashboard" to an owner.

**Done when:** the stage is updated and the next action has a date.

---

## Phase 2 SOPs (write before building)

Write these by hand first, the same way, before Milestone 5 builds anything:

- **#5 Missed calls:** what the front desk does when a call is missed (call back within 10
  minutes, then WhatsApp template).
- **#6 Front-desk coaching:** the call and chat script the best receptionist uses, and the
  weekly 15-minute review of three real conversations.
- **#7 Ads and offers:** how the clinic picks one offer a month, writes it in plain words a
  12-year-old understands, and checks what nearby competitors offer.
