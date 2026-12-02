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
      heroImage: z.object({ src: z.string().startsWith("/"), alt: z.string().min(3) }).optional(),
      /** Who patients contact about their data (NDPA 2023 / privacy questions). */
      privacyContact: z.string().min(3),
    }),

    /**
     * Dark theme. Every text colour is checked against the surfaces it sits on
     * (WCAG AA 4.5:1), so a clinic's colours can't make the page hard to read.
     */
    theme: z.object({
      /** Page background, near-black (#08080A to #141418). */
      background: hexColor,
      /** Cards: booking card, price list, FAQs. */
      card: hexColor,
      /** Buttons and fields sitting on a card. */
      raised: hexColor,
      /** Hairline borders and dividers (decorative). */
      line: hexColor,
      /** Main text. */
      text: hexColor,
      /** Secondary text: durations, labels, notes. */
      muted: hexColor,
      /** Primary actions and active pills, e.g. lime or amber-gold. */
      accent: hexColor,
      /** Text on accent buttons. */
      accentInk: hexColor,
      /** The clinic's own colour, used for the glow behind the headline. */
      brand: hexColor,
    }),

    copy: z.object({
      headline: z.string().min(5).max(70),
      subheadline: z.string().min(5).max(160),
      /** What happens after booking, e.g. "We confirm on WhatsApp within 5 minutes during opening hours." */
      replyPromise: z.string().min(5).max(120),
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
    const t = c.theme;
    const { glow, field } = derivedColors(t);
    const checks: [string, string, string, number][] = [
      ["text", t.text, "background", 4.5],
      ["text", t.text, "card", 4.5],
      ["text", t.text, "raised", 4.5],
      ["muted", t.muted, "background", 4.5],
      ["muted", t.muted, "card", 4.5],
      ["muted", t.muted, "raised", 4.5],
      ["accent", t.accent, "background", 4.5],
      ["accent", t.accent, "card", 4.5],
      ["accentInk", t.accentInk, "accent", 4.5],
      ["text", t.text, "brand", 4.5],
    ];
    const surfaces: Record<string, string> = { background: t.background, card: t.card, raised: t.raised, accent: t.accent, brand: t.brand };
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
    if (contrastRatio(t.muted, glow) < 4.5) {
      ctx.addIssue({ code: "custom", path: ["theme", "brand"], message: "theme.brand is too light: secondary text over the headline glow drops below 4.5:1" });
    }
    if (contrastRatio(field, t.card) < 3) {
      ctx.addIssue({ code: "custom", path: ["theme", "muted"], message: "Form field borders need 3:1 against the card; make theme.muted lighter" });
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
