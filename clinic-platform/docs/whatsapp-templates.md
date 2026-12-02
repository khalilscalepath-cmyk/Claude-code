# WhatsApp and email setup (Milestone 2)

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
