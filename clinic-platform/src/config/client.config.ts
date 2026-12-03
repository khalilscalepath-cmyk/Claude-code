/**
 * Clinic configuration: the ONE place clinic-specific details live.
 *
 * - The shape of a clinic (this file) is shared by every deployment.
 * - Each clinic's details live in `src/config/clients/<id>.ts`.
 * - Which clinic a deployment shows is chosen by the `CLIENT_ID`
 *   environment variable (default: "demo-dental").
 *
 * Co-build swap (on a Google Meet with the clinic manager):
 *   1. Copy `clients/demo-dental.ts` (or `demo-medspa.ts`) to `clients/<clinic-id>.ts`.
 *   2. Replace every value marked [DEMO DATA] with the clinic's real details
 *      and set `mode: "live"`.
 *   3. Register it in `clients/index.ts`, set `CLIENT_ID=<clinic-id>` on Vercel, redeploy.
 *   No other code changes are needed. See docs/SOPs.md → "Co-build swap".
 *
 * Every config is validated when the site builds, so a mistake (a typo in a
 * colour, a voucher pointing at a service that doesn't exist) stops the build
 * instead of breaking the live page.
 */
import { z } from "zod";
import { contrastRatio, derivedColors } from "@/lib/contrast";
import { clientRegistry } from "./clients";

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour like #0E5A4F");

const clockTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour "HH:MM", e.g. "08:30"');

const openingHours = z
  .object({ open: clockTime, close: clockTime })
  .refine((h) => h.open < h.close, "Closing time must be after opening time")
  .nullable(); // null = closed that day

export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** A photo stored in this site's /public folder. */
const localPhoto = z.object({
  src: z.string().startsWith("/", 'Put photos in /public and write the path like "/clients/bright-smile/hero.webp"'),
  alt: z.string().min(3),
});

/** Free-licence placeholder photos for the demo clinics only (docs/demo-photo-credits.md). */
export const DEMO_PHOTO_PREFIX = "/demo-photos/";

const serviceSchema = z.object({
  /** Stable id used in bookings and reports, e.g. "scale-polish". Never rename once live. */
  id: z.string().regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and dashes"),
  name: z.string().min(2),
  /** Price in whole currency units (naira or dollars). 0 shows as "Free". */
  price: z.number().int().nonnegative(),
  /** Show the price as "from ₦X" when the final price depends on the patient. */
  priceFrom: z.boolean().default(false),
  durationMinutes: z.number().int().positive(),
  /** One short line a patient understands, no jargon. */
  description: z.string().max(140).optional(),
  /** Optional photo for this treatment's card (portrait, about 4:5). The clinic's own photo only. */
  image: localPhoto.optional(),
  /**
   * For repeat treatments: days after a visit until the patient is due again (e.g. 182 for a
   * 6-month check-up). Patients who agreed to reminders get one recall message on that day.
   * Leave out for one-off treatments.
   */
  recallAfterDays: z.number().int().min(7).max(730).optional(),
});

export const clientConfigSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    /** URL slug for the demo switcher (/demo/<slug>). */
    slug: z.string().regex(/^[a-z0-9-]+$/),
    /** "demo" shows the [DEMO DATA] banner and the Dental / Med Spa switcher. */
    mode: z.enum(["demo", "live"]),
    category: z.enum(["dental", "medspa"]),

    locale: z.enum(["NG", "US"]),
    currency: z.enum(["NGN", "USD"]),
    primaryChannel: z.enum(["whatsapp", "sms"]),
    /** IANA time zone, e.g. "Africa/Lagos" or "America/New_York". */
    timeZone: z.string().min(3),

    clinic: z.object({
      name: z.string().min(2),
      /** Short form for small spaces and booking references, e.g. "BSD". */
      shortName: z.string().min(2).max(6),
      /** Neighbourhood shown next to the name, e.g. "Wuse II, Abuja". */
      area: z.string().min(2),
      address: z.string().min(5),
      /** Phone number in international format, e.g. "+2348012345678". */
      phone: z.string().regex(/^\+\d{8,15}$/),
      /** WhatsApp number in international format. Often the same as `phone`. */
      whatsapp: z.string().regex(/^\+\d{8,15}$/),
      email: z.email().optional(),
      /** Where new-booking alerts go. Falls back to CLINIC_ALERT_EMAIL. */
      alertEmail: z.email().optional(),
      mapsUrl: z.url(),
      googleReviewUrl: z.url(),
      /** Current Google rating and count, shown as social proof. */
      googleRating: z.number().min(1).max(5).optional(),
      googleReviewCount: z.number().int().nonnegative().optional(),
      /** Optional logo in /public, e.g. "/clients/bright-smile/logo.svg". Initials are used when absent. */
      logo: z.object({ src: z.string(), alt: z.string() }).optional(),
      /**
       * Optional photo for the top of the page, in /public (e.g. "/clients/bright-smile/hero.jpg").
       * Use the clinic's own photo only, never stock. Without one, a dark gradient is shown.
       */
      heroImage: localPhoto.optional(),
      /** Who patients contact about their data (NDPA 2023 / privacy questions). */
      privacyContact: z.string().min(3),
    }),

    /**
     * Boutique look: a dark frame (headline, footer, booking bar) around warm light
     * cards, with one highlight colour for pills and main buttons. Every text colour is
     * checked against what it sits on (WCAG AA 4.5:1), so a clinic's colours can't make
     * the page hard to read.
     */
    theme: z.object({
      /** Dark frame behind the headline, footer and bottom bar. */
      frame: hexColor,
      /** Text on the frame. */
      frameText: hexColor,
      /** Secondary text on the frame. */
      frameMuted: hexColor,
      /** Page background: warm cream. */
      canvas: hexColor,
      /** Cards: booking card, treatments, FAQs. */
      card: hexColor,
      /** Buttons and chips sitting on a card. */
      raised: hexColor,
      /** Hairline borders and dividers (decorative). */
      line: hexColor,
      /** Main text on light surfaces. */
      text: hexColor,
      /** Secondary text on light surfaces. */
      muted: hexColor,
      /** Highlight for pills and main buttons, e.g. yellow-lime. */
      accent: hexColor,
      /** Text on the highlight colour. */
      accentInk: hexColor,
      /** The clinic's own colour, kept for clinic-specific details. */
      brand: hexColor,
    }),

    copy: z.object({
      headline: z.string().min(5).max(70),
      subheadline: z.string().min(5).max(160),
      /** What happens after booking, e.g. "We confirm on WhatsApp within 5 minutes during opening hours." */
      replyPromise: z.string().min(5).max(120),
      /** Short form for the quick-info strip, e.g. "5 min". */
      replyTime: z.string().min(1).max(12).optional(),
      metaDescription: z.string().min(20).max(170),
    }),

    voucher: z
      .object({
        headline: z.string().min(2).max(24),
        detail: z.string().min(2).max(60),
        terms: z.string().min(2).max(90),
        code: z.string().regex(/^[A-Z0-9-]{3,16}$/),
        /** The service this voucher applies to; tapping the voucher pre-selects it. */
        serviceId: z.string(),
      })
      .optional(),

    services: z.array(serviceSchema).min(1).max(12),

    hours: z.object({
      sun: openingHours,
      mon: openingHours,
      tue: openingHours,
      wed: openingHours,
      thu: openingHours,
      fri: openingHours,
      sat: openingHours,
    }),

    faqs: z.array(z.object({ q: z.string().min(5), a: z.string().min(5) })).max(10),

    /**
     * Friend referrals (SOP 4). After a patient taps "It was great", they get a personal
     * booking link to share, and both get this reward. Leave out to skip the referral message.
     */
    referral: z
      .object({
        /** What both people get, finishing "you'll both get …", e.g. "₦5,000 off your next visit". */
        reward: z.string().min(3).max(60),
      })
      .optional(),

    /**
     * Phase 2, not built yet (SOPs 8 to 10; src/lib/phase2.ts). Always off: switching one on
     * is refused until that part is built and agreed. Leave out of a clinic's file.
     */
    phase2: z
      .object({
        missedCalls: z.literal(false, { error: "Missed-call text-back is Phase 2 and not built yet (SOP 8)" }).default(false),
        callNotes: z.literal(false, { error: "Call notes on the front desk are Phase 2 and not built yet (SOP 9)" }).default(false),
        adTracking: z.literal(false, { error: "Ad conversion tracking is Phase 2 and not built yet (SOP 10)" }).default(false),
      })
      .default({ missedCalls: false, callNotes: false, adTracking: false }),
  })
  .superRefine((c, ctx) => {
    const ids = c.services.map((s) => s.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: "custom", path: ["services"], message: "Service ids must be unique" });
    }
    if (c.voucher && !ids.includes(c.voucher.serviceId)) {
      ctx.addIssue({
        code: "custom",
        path: ["voucher", "serviceId"],
        message: `Voucher points at "${c.voucher.serviceId}", which is not in services`,
      });
    }
    if (c.locale === "NG" && c.currency !== "NGN") {
      ctx.addIssue({ code: "custom", path: ["currency"], message: 'NG clinics use "NGN"' });
    }
    if (c.locale === "US" && c.currency !== "USD") {
      ctx.addIssue({ code: "custom", path: ["currency"], message: 'US clinics use "USD"' });
    }
    // Demo photos are strangers from a photo library: never on a real clinic's page.
    if (c.mode === "live") {
      // Every patient is sent this link after a visit, so it must be the clinic's own.
      if (/DEMO_DATA|example\.(com|org)/i.test(c.clinic.googleReviewUrl)) {
        ctx.addIssue({
          code: "custom",
          path: ["clinic", "googleReviewUrl"],
          message: "Use the clinic's own Google review link (see docs/SOPs.md → SOP 4), not the demo one.",
        });
      }
      const photos = [
        { path: ["clinic", "heroImage"], src: c.clinic.heroImage?.src },
        { path: ["clinic", "logo"], src: c.clinic.logo?.src },
        ...c.services.map((svc, i) => ({ path: ["services", i, "image"], src: svc.image?.src })),
      ];
      for (const photo of photos) {
        if (photo.src?.startsWith(DEMO_PHOTO_PREFIX)) {
          ctx.addIssue({
            code: "custom",
            path: photo.path,
            message: "Demo photos can't be used on a live clinic page. Use the clinic's own photos.",
          });
        }
      }
    }

    const t = c.theme;
    const { field } = derivedColors(t);
    const surfaces: Record<string, string> = {
      frame: t.frame,
      canvas: t.canvas,
      card: t.card,
      raised: t.raised,
      accent: t.accent,
    };
    const checks: [string, string, string, number][] = [
      ["text", t.text, "canvas", 4.5],
      ["text", t.text, "card", 4.5],
      ["text", t.text, "raised", 4.5],
      ["muted", t.muted, "canvas", 4.5],
      ["muted", t.muted, "card", 4.5],
      ["muted", t.muted, "raised", 4.5],
      ["frameText", t.frameText, "frame", 4.5],
      ["frameMuted", t.frameMuted, "frame", 4.5],
      ["accent", t.accent, "frame", 4.5],
      ["accentInk", t.accentInk, "accent", 4.5],
      ["brand", t.brand, "card", 3],
    ];
    for (const [fg, fgHex, bg, min] of checks) {
      const ratio = contrastRatio(fgHex, surfaces[bg]);
      if (ratio < min) {
        ctx.addIssue({
          code: "custom",
          path: ["theme", fg],
          message: `theme.${fg} on theme.${bg} has contrast ${ratio.toFixed(2)}:1; it needs at least ${min}:1 to be readable`,
        });
      }
    }
    if (contrastRatio(field, t.card) < 3) {
      ctx.addIssue({ code: "custom", path: ["theme", "muted"], message: "Form field borders need 3:1 against the card; make theme.muted darker" });
    }
    if (Object.values(c.hours).every((h) => h === null)) {
      ctx.addIssue({ code: "custom", path: ["hours"], message: "Clinic must open at least one day" });
    }
  });

/** What you write in a `clients/<id>.ts` file (defaults allowed). */
export type ClientConfigInput = z.input<typeof clientConfigSchema>;
/** The validated config the app uses. */
export type ClientConfig = z.output<typeof clientConfigSchema>;
export type Service = ClientConfig["services"][number];
export type OpeningHours = ClientConfig["hours"];

export const DEFAULT_CLIENT_ID = "demo-dental";

const cache = new Map<string, ClientConfig>();

/** Load and validate one clinic's config. Throws with a readable message if it's wrong. */
export function getClient(id: string): ClientConfig {
  const hit = cache.get(id);
  if (hit) return hit;
  const raw = clientRegistry[id];
  if (!raw) {
    throw new Error(
      `Unknown CLIENT_ID "${id}". Known clients: ${Object.keys(clientRegistry).join(", ")}`,
    );
  }
  const parsed = clientConfigSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Client config "${id}" is invalid:\n${z.prettifyError(parsed.error)}`);
  }
  if (parsed.data.id !== id) {
    throw new Error(`Client config registered as "${id}" has id "${parsed.data.id}"`);
  }
  cache.set(id, parsed.data);
  return parsed.data;
}

/** The clinic this deployment serves, chosen by the CLIENT_ID environment variable. */
export function getActiveClient(): ClientConfig {
  return getClient(process.env.CLIENT_ID?.trim() || DEFAULT_CLIENT_ID);
}

/** The active clinic's config. */
export const clientConfig: ClientConfig = getActiveClient();

/** Demo presets reachable at /demo/<slug>. Empty when a live clinic is active. */
export function getDemoClients(): ClientConfig[] {
  if (getActiveClient().mode !== "demo") return [];
  return Object.keys(clientRegistry)
    .map(getClient)
    .filter((c) => c.mode === "demo");
}

/** Client ids allowed to submit bookings to this deployment. */
export function getBookableClientIds(): string[] {
  const active = getActiveClient();
  return active.mode === "demo" ? getDemoClients().map((c) => c.id) : [active.id];
}
