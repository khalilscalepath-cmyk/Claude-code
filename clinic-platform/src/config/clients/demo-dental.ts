/**
 * [DEMO DATA] Sample dental clinic used for the generic demo.
 * Every name, number, price, address and rating in this file is a placeholder.
 * Replace all of it with the clinic's real details during the co-build call.
 */
import type { ClientConfigInput } from "../client.config";

export const demoDental = {
  id: "demo-dental",
  slug: "dental",
  mode: "demo",
  category: "dental",

  locale: "NG",
  currency: "NGN",
  primaryChannel: "whatsapp",
  timeZone: "Africa/Lagos",

  clinic: {
    name: "Bright Smile Dental", // [DEMO DATA]
    shortName: "BSD", // [DEMO DATA]
    area: "Wuse II, Abuja", // [DEMO DATA]
    address: "00 Aminu Kano Crescent, Wuse II, Abuja", // [DEMO DATA]
    phone: "+2348000000001", // [DEMO DATA]
    whatsapp: "+2348000000001", // [DEMO DATA]
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=Wuse+II+Abuja", // [DEMO DATA]
    googleReviewUrl: "https://search.google.com/local/writereview?placeid=DEMO_DATA", // [DEMO DATA]
    googleRating: 4.8, // [DEMO DATA]
    googleReviewCount: 126, // [DEMO DATA]
    privacyContact: "privacy@example.com", // [DEMO DATA]
    // [DEMO DATA] free-licence placeholder photos (docs/demo-photo-credits.md). Live clinics use their own.
    heroImage: {
      src: "/demo-photos/dental/hero.webp",
      alt: "A smiling patient in the dental chair checks her teeth in a hand mirror",
    },
  },

  theme: {
    frame: "#0F1412", // green-black
    frameText: "#F4F1EA",
    frameMuted: "#A9B3AD",
    canvas: "#EEEBE3", // warm cream
    card: "#FFFDF8",
    raised: "#F3F0E8",
    line: "#E2DDD2",
    text: "#1A1C1A",
    muted: "#5F655F",
    accent: "#D7F04A", // yellow-lime
    accentInk: "#1A1C1A",
    brand: "#1F6B5C", // pine green
  },

  copy: {
    headline: "Book your dental visit in under a minute",
    subheadline:
      "Choose a treatment and a time that suits you. We'll confirm on WhatsApp, so there's no phone queue.",
    replyPromise: "We confirm the exact time on WhatsApp within 5 minutes during opening hours",
    replyTime: "5 min",
    metaDescription:
      "Book a check-up, cleaning, whitening or emergency visit in Wuse II, Abuja. Pick a time online and get confirmed on WhatsApp.",
  },

  voucher: {
    headline: "₦10,000 off", // [DEMO DATA]
    detail: "your first check-up, scale and polish",
    terms: "New patients only. Book by 31 December.", // [DEMO DATA]
    code: "SMILE10", // [DEMO DATA]
    serviceId: "scale-polish",
  },

  // [DEMO DATA] prices
  services: [
    {
      id: "scale-polish",
      image: { src: "/demo-photos/dental/scale-polish.webp", alt: "A dental hygienist cleaning a patient's teeth" },
      name: "Check-up, scale and polish",
      price: 35000,
      durationMinutes: 45,
      description: "Exam, clean and polish, with advice on keeping your gums healthy",
      recallAfterDays: 182, // [DEMO DATA] recall gap
    },
    {
      id: "whitening",
      image: { src: "/demo-photos/dental/whitening.webp", alt: "A dentist matching a smiling patient's tooth shade" },
      name: "Teeth whitening",
      price: 150000,
      priceFrom: true,
      durationMinutes: 60,
      description: "In-clinic whitening, with your shade checked before and after",
    },
    {
      id: "fillings",
      image: { src: "/demo-photos/dental/fillings.webp", alt: "A dentist examining a patient's teeth with dental tools" },
      name: "Tooth-coloured fillings",
      price: 40000,
      priceFrom: true,
      durationMinutes: 45,
      description: "Fix a cavity with a filling that matches your tooth",
    },
    {
      id: "toothache",
      image: { src: "/demo-photos/dental/toothache.webp", alt: "A dentist checking a patient who has toothache" },
      name: "Toothache or emergency visit",
      price: 25000,
      durationMinutes: 30,
      description: "A same-week visit to find the cause and ease the pain",
    },
    {
      id: "aligners",
      image: { src: "/demo-photos/dental/aligners.webp", alt: "A patient looking at his teeth in a mirror with his dentist" },
      name: "Braces and clear aligners consult",
      price: 20000,
      durationMinutes: 30,
      description: "See your options and the full price before you decide",
    },
    {
      id: "kids-checkup",
      image: { src: "/demo-photos/dental/kids-checkup.webp", alt: "A child laughing in the dental chair" },
      name: "Children's check-up",
      price: 15000,
      durationMinutes: 30,
      description: "A gentle visit for ages 3 to 12",
      recallAfterDays: 182, // [DEMO DATA] recall gap
    },
  ],

  // [DEMO DATA] opening hours (clinic local time)
  hours: {
    sun: null,
    mon: { open: "08:00", close: "18:00" },
    tue: { open: "08:00", close: "18:00" },
    wed: { open: "08:00", close: "18:00" },
    thu: { open: "08:00", close: "18:00" },
    fri: { open: "08:00", close: "18:00" },
    sat: { open: "09:00", close: "15:00" },
  },

  referral: {
    reward: "₦5,000 off your next visit", // [DEMO DATA]
  },

  faqs: [
    {
      q: "How fast will you confirm my appointment?",
      a: "We reply on WhatsApp within 5 minutes during opening hours with your exact time. Requests sent after hours are confirmed first thing the next morning.",
    },
    {
      q: "Do you accept HMOs?",
      a: "Yes, we work with several HMOs. Send your HMO name and ID number on WhatsApp and we'll check your cover before your visit.",
    },
    {
      q: "How can I pay?",
      a: "Bank transfer, card (POS) or cash at the clinic. We tell you the full price before any treatment starts.",
    },
    {
      q: "Can I change or cancel my booking?",
      a: "Yes. Reply to our WhatsApp message any time before your visit and we'll move it for you.",
    },
    {
      q: "Is there parking?",
      a: "Yes, there is free parking in front of the clinic.",
    },
  ],
} satisfies ClientConfigInput;
