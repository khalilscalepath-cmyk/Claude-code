/**
 * [DEMO DATA] Sample med spa used for the generic demo.
 * Every name, number, price, address and rating in this file is a placeholder.
 * Replace all of it with the clinic's real details during the co-build call.
 */
import type { ClientConfigInput } from "../client.config";

export const demoMedspa = {
  id: "demo-medspa",
  slug: "medspa",
  mode: "demo",
  category: "medspa",

  locale: "NG",
  currency: "NGN",
  primaryChannel: "whatsapp",
  timeZone: "Africa/Lagos",

  clinic: {
    name: "Glow Med Spa", // [DEMO DATA]
    shortName: "GMS", // [DEMO DATA]
    area: "Maitama, Abuja", // [DEMO DATA]
    address: "00 Gana Street, Maitama, Abuja", // [DEMO DATA]
    phone: "+2348000000002", // [DEMO DATA]
    whatsapp: "+2348000000002", // [DEMO DATA]
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=Maitama+Abuja", // [DEMO DATA]
    googleReviewUrl: "https://search.google.com/local/writereview?placeid=DEMO_DATA", // [DEMO DATA]
    googleRating: 4.9, // [DEMO DATA]
    googleReviewCount: 84, // [DEMO DATA]
    privacyContact: "privacy@example.com", // [DEMO DATA]
    // [DEMO DATA] free-licence placeholder photos (docs/demo-photo-credits.md). Live clinics use their own.
    heroImage: {
      src: "/demo-photos/medspa/hero.webp",
      alt: "A client relaxing during a cleansing facial",
    },
  },

  theme: {
    frame: "#16100F", // warm brown-black
    frameText: "#F6F0EC",
    frameMuted: "#B8ABA6",
    canvas: "#F1ECE6", // warm cream
    card: "#FFFCF8",
    raised: "#F5EFE9",
    line: "#E6DDD5",
    text: "#1E1918",
    muted: "#6A5F5B",
    accent: "#F3D46B", // butter yellow
    accentInk: "#1E1918",
    brand: "#7A3E55", // plum rose
  },

  copy: {
    headline: "Book your skin treatment in under a minute",
    subheadline:
      "Choose a treatment and a time that suits you. We'll confirm on WhatsApp, so there's no phone queue.",
    replyPromise: "We confirm the exact time on WhatsApp within 5 minutes during opening hours",
    replyTime: "5 min",
    metaDescription:
      "Book a facial, peel, laser hair removal or skin consultation in Maitama, Abuja. Pick a time online and get confirmed on WhatsApp.",
  },

  voucher: {
    headline: "₦15,000 off", // [DEMO DATA]
    detail: "your first signature facial",
    terms: "New clients only. Book by 31 December.", // [DEMO DATA]
    code: "GLOW15", // [DEMO DATA]
    serviceId: "signature-facial",
  },

  // [DEMO DATA] prices
  services: [
    {
      id: "signature-facial",
      image: { src: "/demo-photos/medspa/signature-facial.webp", alt: "A therapist giving a client a facial massage" },
      name: "Signature hydrating facial",
      price: 45000,
      durationMinutes: 60,
      description: "Deep cleanse, exfoliation and hydration for an instant glow",
      recallAfterDays: 42, // [DEMO DATA] recall gap
    },
    {
      id: "chemical-peel",
      image: { src: "/demo-photos/medspa/chemical-peel.webp", alt: "Close-up of a client wearing a skin treatment mask" },
      name: "Chemical peel",
      price: 60000,
      priceFrom: true,
      durationMinutes: 45,
      description: "Evens skin tone and fades dark marks over a short course",
      recallAfterDays: 28, // [DEMO DATA] recall gap
    },
    {
      id: "laser-hair",
      image: { src: "/demo-photos/medspa/laser-hair.webp", alt: "A clinician using a laser device on a client's face" },
      name: "Laser hair removal",
      price: 50000,
      priceFrom: true,
      durationMinutes: 30,
      description: "Smoother skin with fewer shaves, priced by area",
      recallAfterDays: 42, // [DEMO DATA] recall gap
    },
    {
      id: "microneedling",
      image: { src: "/demo-photos/medspa/microneedling.webp", alt: "A clinician treating a client's skin with a handheld device" },
      name: "Microneedling",
      price: 90000,
      priceFrom: true,
      durationMinutes: 60,
      description: "Softens acne scars and fine lines over a course of visits",
      recallAfterDays: 42, // [DEMO DATA] recall gap
    },
    {
      id: "dermaplaning",
      image: { src: "/demo-photos/medspa/dermaplaning.webp", alt: "A clinician preparing a client's skin for treatment" },
      name: "Dermaplaning",
      price: 35000,
      durationMinutes: 45,
      description: "Removes fine hair and dead skin so makeup sits smoothly",
      recallAfterDays: 35, // [DEMO DATA] recall gap
    },
    {
      id: "skin-consult",
      image: { src: "/demo-photos/medspa/skin-consult.webp", alt: "A smiling clinician beside a client on the treatment bed" },
      name: "Skin consultation",
      price: 0,
      durationMinutes: 30,
      description: "A skin check and a written plan, with no obligation to book",
    },
  ],

  // [DEMO DATA] opening hours (clinic local time)
  hours: {
    sun: { open: "12:00", close: "17:00" },
    mon: null,
    tue: { open: "10:00", close: "19:00" },
    wed: { open: "10:00", close: "19:00" },
    thu: { open: "10:00", close: "19:00" },
    fri: { open: "10:00", close: "19:00" },
    sat: { open: "10:00", close: "18:00" },
  },

  referral: {
    reward: "₦7,500 off your next treatment", // [DEMO DATA]
  },

  faqs: [
    {
      q: "How fast will you confirm my appointment?",
      a: "We reply on WhatsApp within 5 minutes during opening hours with your exact time. Requests sent after hours are confirmed first thing the next day.",
    },
    {
      q: "Do I need a consultation first?",
      a: "For peels, laser and microneedling we start with a short skin check, which is included in your first visit.",
    },
    {
      q: "Are your treatments suitable for darker skin?",
      a: "Yes. Settings and products are chosen for your skin type, and we patch-test before peels and laser.",
    },
    {
      q: "How can I pay?",
      a: "Bank transfer, card (POS) or cash. We tell you the full price before your treatment starts.",
    },
    {
      q: "Can I change or cancel my booking?",
      a: "Yes. Reply to our WhatsApp message up to 24 hours before your visit and we'll move it for you.",
    },
  ],
} satisfies ClientConfigInput;
