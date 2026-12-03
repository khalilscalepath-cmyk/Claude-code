# WhatsApp and email setup (Milestones 2 and 4)

The booking page confirms every request on WhatsApp within seconds and emails the front desk.
Without keys it runs in the sandbox: the patient sees a preview of the message on screen and
nothing is sent. This page is everything needed to switch the real thing on.

Never paste keys into chat, code or a ticket. They go in **Vercel → Project → Settings →
Environment Variables** only, then redeploy.

## 1. The confirmation template

WhatsApp only lets a business message a patient first with a template Meta has approved.
Create this one exactly (WhatsApp Manager → Message templates → Create template):

| Field | Value |
|---|---|
| Category | **Utility** |
| Name | `booking_request_received` (or set `WHATSAPP_TEMPLATE_CONFIRMATION`) |
| Language | English (`en`; or set `WHATSAPP_TEMPLATE_LANG`, e.g. `en_US`) |
| Header | none |
| Footer | none |

**Body** (copy exactly; it must match `CONFIRMATION_TEMPLATE_BODY` in
`src/lib/messaging/templates.ts` word for word):

```
Hi {{1}}, {{2}} has your booking request for {{3}} on {{4}}. We'll message you here to confirm the exact time. Your reference is {{5}}. Reply STOP to opt out.
```

Sample values Meta asks for:

| Variable | Means | Sample |
|---|---|---|
| `{{1}}` | first name | Amaka |
| `{{2}}` | clinic name | Bright Smile Dental |
| `{{3}}` | treatment | Check-up, scale and polish |
| `{{4}}` | day and time window | Thu 3 Dec, morning (8am–12pm) |
| `{{5}}` | reference | BSD-7K2QM |

**Buttons:** add three **Quick reply** buttons, in this order:

1. `Prices`
2. `Location`
3. `Change time`

When a patient taps one, the site answers straight away with fixed text built from the clinic
config (price list and offer, address with map link and hours, or "reply with the time that
suits you"). Typed messages are left for the front desk (SOP 2). Replying **STOP** opts the
number out: it gets one last "you won't hear from us" message and nothing after that.

Approval usually takes minutes. If Meta moves it to Marketing, take out anything that reads
like a promotion and resubmit as Utility.

## 2. Meta app and number

1. Go to developers.facebook.com → My Apps → Create app → type **Business** → add the
   **WhatsApp** product.
2. WhatsApp → API Setup gives a free **test number** and its **Phone number ID**. The test
   number can message up to 5 numbers you verify on that page: add your own phone there for
   demos.
3. Make a permanent token: Business Settings → System users → add a system user (Admin) →
   Assign assets → your app (full control) and your WhatsApp account → Generate token with
   `whatsapp_business_messaging` and `whatsapp_business_management`. Temporary tokens from the
   API Setup page expire after 24 hours.
4. App settings → Basic → **App secret** (Show).
5. In Vercel add:

| Variable | Value |
|---|---|
| `WHATSAPP_TOKEN` | the system-user token |
| `WHATSAPP_PHONE_NUMBER_ID` | from API Setup |
| `WHATSAPP_APP_SECRET` | from App settings → Basic |
| `WHATSAPP_VERIFY_TOKEN` | any long random string you make up |
| `DATABASE_URL` | Neon Postgres from the Vercel Marketplace, then `npm run db:migrate` once |

`DATABASE_URL` matters for real use: the booking, the delivery receipt and the button tap can
each reach a different server, and only a database is shared between them.

6. Redeploy, then WhatsApp → Configuration → Webhook → Edit:
   - Callback URL: `https://clinic-growth-demo.vercel.app/api/webhooks/whatsapp`
     (a clinic's own domain once it has one)
   - Verify token: the same `WHATSAPP_VERIFY_TOKEN`
   - Verify and save, then under Webhook fields **subscribe to `messages`**.

The webhook refuses every event unless it is signed with the app secret, and refuses to run at
all if `WHATSAPP_TOKEN` is set without `WHATSAPP_APP_SECRET`.

7. Test: book on the page with your verified number. The confirmation arrives on WhatsApp, the
   page shows "Sent to your WhatsApp in X seconds", and tapping **Prices** answers within a
   few seconds.

For a clinic going live, add its own number to the WhatsApp account (it can't be in use on the
WhatsApp app at the same time), verify the business, and create the same template there.

## 3. Front-desk email (Resend)

1. resend.com → API Keys → Create (sending access). Add it as `RESEND_API_KEY`.
2. Set where alerts go: `clinic.alertEmail` in the clinic's config file, or
   `CLINIC_ALERT_EMAIL` in Vercel.
3. Until a domain is verified in Resend (Domains → Add), keep the default sender
   `Clinic bookings <onboarding@resend.dev>`: it can only deliver to the email address that
   owns the Resend account. After verifying, set `RESEND_FROM`, e.g.
   `Bright Smile Dental <bookings@brightsmile.ng>`.

Each alert says whether the patient's WhatsApp confirmation went out. When it didn't, it says
so in the first lines and carries a one-tap WhatsApp link to reply by hand.

## 4. What is logged

Every message in and out is stored (`messages` table, or memory in the sandbox) with its
status: `sending → sent → delivered → read`, or `failed` with Meta's reason. The booking keeps
`responseSeconds`: seconds from the request arriving to the confirmation going out. Opt-outs are
kept per clinic (`opt_outs`). Logs never contain names or numbers.

Limits: one confirmation per number every 10 minutes and three a day; five booking requests an
hour from one device (by a one-way hash of its IP, salted with `IP_HASH_SALT`).

## 5. SMS clinics (US/UK)

Clinics with `primaryChannel: "sms"` stay in the sandbox for now: the preview shows on screen and
the front-desk email still goes out. An SMS provider is added when the first US/UK clinic signs.

## 6. After the booking: six more templates (Milestone 4)

These go out on their own once the front desk uses `/desk` (SOPs 2 to 4). Create each one in
WhatsApp Manager exactly as below: the body must match `VISIT_TEMPLATES` in
`src/lib/messaging/visit-templates.ts` word for word (a test checks this file against it).
Language as for the confirmation (`WHATSAPP_TEMPLATE_LANG`). Each name can be changed with its
environment variable.

Every message is checked again just before it goes: nothing is sent after STOP, to a patient
who didn't tick the consent box, between 8pm and 8am clinic time, or when the visit was undone,
moved or cancelled. Recall and the review reminder share a limit of one a week per patient.

### B. Booked: `booking_confirmed` (Utility)

Sent when the front desk taps **Confirm**, **Change time** or **Book again**, and for a visit
added at the desk for a later day. Env: `WHATSAPP_TEMPLATE_BOOKED`.

```
You're booked for {{1}} on {{2}} at {{3}} at {{4}}, {{5}}. Directions: {{6}}. Reply here if you need to change anything.
```

| Variable | Means | Sample |
|---|---|---|
| `{{1}}` | treatment | Check-up, scale and polish |
| `{{2}}` | day | Fri 4 Dec |
| `{{3}}` | time | 9:30am |
| `{{4}}` | clinic name | Bright Smile Dental |
| `{{5}}` | address | 00 Aminu Kano Crescent, Wuse II, Abuja |
| `{{6}}` | maps link | https://maps.google.com/?q=Wuse+II+Abuja |

Buttons: none.

### E. Day-before reminder: `appointment_reminder` (Utility)

Sent at about 9am the day before (skipped if the booked message went out in the last 18 hours).
Env: `WHATSAPP_TEMPLATE_REMINDER`.

```
Hi {{1}}, a reminder that you're booked at {{2}} tomorrow at {{3}} for {{4}}. Tap a button below to let us know.
```

| Variable | Means | Sample |
|---|---|---|
| `{{1}}` | first name | Amaka |
| `{{2}}` | clinic name | Bright Smile Dental |
| `{{3}}` | time | 9:30am |
| `{{4}}` | treatment | check-up, scale and polish |

Buttons, **Quick reply**, in this order: `I'll be there` · `Change time`

### G. Missed visit: `missed_visit` (Utility)

Sent one minute after **Didn't come** (time to undo). Env: `WHATSAPP_TEMPLATE_NO_SHOW`.

```
Hi {{1}}, we missed you at {{2}} on {{3}}. No problem, these things happen. Would {{4}} or {{5}} work instead? Reply here and we'll book it.
```

| Variable | Means | Sample |
|---|---|---|
| `{{1}}` | first name | Amaka |
| `{{2}}` | clinic name | Bright Smile Dental |
| `{{3}}` | appointment day | Thu 3 Dec |
| `{{4}}` | next open day | tomorrow |
| `{{5}}` | the open day after | Sat 5 Dec |

Buttons: none.

### K. Thank you and review: `visit_thank_you` (Utility)

Sent to **every** patient one minute after **Visit completed** (no review gating). Env:
`WHATSAPP_TEMPLATE_REVIEW`.

```
Thank you for visiting {{1}}, {{2}}. How was your visit? If you have a minute, a quick Google review helps other people in {{3}} find us.
```

| Variable | Means | Sample |
|---|---|---|
| `{{1}}` | clinic name | Bright Smile Dental |
| `{{2}}` | first name | Amaka |
| `{{3}}` | city | Abuja |

Buttons, in this order:

1. **Quick reply** `It was great` (sends the referral message L)
2. **Quick reply** `Something wasn't right` (apology, and an email to the manager)
3. **Visit website**, dynamic URL: `https://<your site>/r/{{1}}`, text `Leave a Google review`,
   sample `https://clinic-growth-demo.vercel.app/r/k3m9x2q7pa`

The `/r/` link records that the patient opened it, then forwards to the clinic's Google review
form (`clinic.googleReviewUrl`). Use the site's real domain: the one in `SITE_URL`, or the
Vercel production domain.

### K2. Review reminder: `review_reminder` (Marketing)

Sent once, on the morning of day 3, only if the review link wasn't opened and the patient
didn't say something was wrong. Env: `WHATSAPP_TEMPLATE_REVIEW_REMINDER`.

```
Hi {{1}}, if you didn't get a chance yet, here's the link to share how your visit to {{2}} went. Thank you.
```

| Variable | Means | Sample |
|---|---|---|
| `{{1}}` | first name | Amaka |
| `{{2}}` | clinic name | Bright Smile Dental |

Button: **Visit website**, dynamic URL `https://<your site>/r/{{1}}`, text `Leave a Google review`.

### H. Recall: `recall_due` (Marketing)

Sent when the treatment's recall gap has passed (e.g. 6 months for a check-up), **only** to
patients who ticked "Also remind me when my next check-up is due" (or agreed at the desk), and
not if they've booked again since. At most 200 a day per clinic. Env: `WHATSAPP_TEMPLATE_RECALL`.

```
Hi {{1}}, it's been about {{2}} since your last {{3}} at {{4}}. Would you like to book your next one? Tap below to pick a time that suits.
```

| Variable | Means | Sample |
|---|---|---|
| `{{1}}` | first name | Amaka |
| `{{2}}` | time since the visit | 6 months |
| `{{3}}` | treatment | check-up, scale and polish |
| `{{4}}` | clinic name | Bright Smile Dental |

Buttons, **Quick reply**, in this order: `Book my visit` · `Stop reminders`

### Replies that need no template

When the patient taps a button, the answer goes back inside WhatsApp's 24-hour window, so it is
plain text: the referral link after **It was great**, the apology after **Something wasn't
right**, "See you on …" after **I'll be there**, the booking link after **Book my visit**, and
the confirmation after **Stop reminders**.

## 7. The daily run (`CRON_SECRET`)

`vercel.json` asks Vercel to call `/api/cron/reactivate` every day at 09:00 UTC (10am in Abuja
and Lagos). It sends the reminders, review reminders and recalls that are due. Vercel signs the
call with `CRON_SECRET`; without it (or with fewer than 16 characters) the run refuses to start.

1. Vercel → Project → Settings → Environment Variables → add `CRON_SECRET`: any random string
   of 16 or more characters. Never share it.
2. Redeploy. Vercel → Project → Settings → Cron Jobs shows the job and its last run.

The thank-you (K), booked (B) and missed-visit (G) messages don't wait for the daily run: they
go from the front-desk screen itself.

## 8. A clinic's own booking system (`VISIT_WEBHOOK_SECRET`, optional)

If the clinic already marks visits as done in its own software, it can call
`POST /api/webhooks/visit-completed` instead of the front desk tapping **Visit completed**:

```
Authorization: Bearer <VISIT_WEBHOOK_SECRET>
Content-Type: application/json

{ "phone": "+2348031234567", "reference": "BSD-7K2QM" }
```

`reference` is optional (the latest confirmed booking from that number is used). The secret
must be 16 or more characters; without it the endpoint doesn't exist (404).

## 9. Phase 2 drafts (not submitted, not sent by the software)

These are written so the wording is agreed before anything is built. The front desk sends them
by hand today (SOP 8). Don't submit them to Meta until the matching feature is built.

| Name | Category | Body | Variables |
|---|---|---|---|
| `missed_call` (N) | Utility | Hi, this is {{1}}. We missed your call and we're sorry. Reply here with what you need, or book a time at {{2}}. | 1 clinic name, 2 booking link |

Phase 2 settings, listed in `.env.example` but not read by the code yet:
`MISSED_CALL_WEBHOOK_SECRET` (a phone line that reports missed calls), `META_PIXEL_ID`,
`META_CONVERSIONS_TOKEN` and `GOOGLE_ADS_CONVERSION_ID` (sending confirmed bookings back to ad
platforms, SOP 10).

**Missed-call event (agreed shape, no endpoint yet).** When a phone line can report missed
calls, it will POST this JSON, signed with `MISSED_CALL_WEBHOOK_SECRET`: header `X-Signature` is
the hex HMAC-SHA256 of the raw body. The type is `MissedCallEvent` in `src/lib/phase2.ts`.

```json
{
  "callId": "provider-call-id",
  "clinicNumber": "+2348000000000",
  "callerNumber": "+2348030000000",
  "at": "2026-12-02T09:41:00+01:00",
  "ringSeconds": 18,
  "voicemail": false
}
```

The same `callId` sent twice is one call. The caller's number is never written to logs. Until
this is built, SOP 8 is done by hand.
