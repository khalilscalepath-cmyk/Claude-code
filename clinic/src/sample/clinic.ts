/**
 * Synthetic sample clinic. Every name, number and address here is made up:
 * phone numbers use the 555-01xx range reserved for fiction, emails use example.com.
 * Replace with a real clinic's details only during onboarding, never in this file.
 */

export const SAMPLE_CLINIC = {
  slug: "cedar-row",
  name: "Cedar Row Dental & Skin",
  shortName: "Cedar Row",
  timezone: "America/Chicago",
  phone: "+13125550100",
  phoneDisplay: "(312) 555-0100",
  addressLine: "1420 Cedar Row, Suite 200",
  reviewUrl: "https://search.google.com/local/writereview?placeid=SAMPLE-PLACE-ID",
} as const;

export type SampleService = {
  id: string;
  name: string;
  minutes: number;
  line: "dental" | "skin";
  note: string;
};

export const SAMPLE_SERVICES: SampleService[] = [
  {
    id: "new-patient",
    name: "New patient exam & cleaning",
    minutes: 60,
    line: "dental",
    note: "X-rays included",
  },
  { id: "cleaning", name: "Cleaning", minutes: 45, line: "dental", note: "Returning patients" },
  {
    id: "tooth-pain",
    name: "Tooth pain or broken tooth",
    minutes: 30,
    line: "dental",
    note: "Same-day when we can",
  },
  {
    id: "whitening",
    name: "Whitening consult",
    minutes: 20,
    line: "dental",
    note: "Free, no obligation",
  },
  {
    id: "skin-consult",
    name: "Skin consultation",
    minutes: 30,
    line: "skin",
    note: "Plan your treatment",
  },
  {
    id: "wrinkle-relaxer",
    name: "Wrinkle relaxer appointment",
    minutes: 30,
    line: "skin",
    note: "Returning skin patients",
  },
  { id: "facial", name: "Hydrating facial", minutes: 50, line: "skin", note: "No downtime" },
];

export const SAMPLE_STAFF = [
  { email: "dana.whitfield@example.com", displayName: "Dana Whitfield", role: "owner" },
  { email: "marcus.bell@example.com", displayName: "Marcus Bell", role: "manager" },
  { email: "priya.natarajan@example.com", displayName: "Priya Natarajan", role: "front_desk" },
] as const;

type SampleContact = {
  key: string;
  kind: "patient" | "lead";
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  timezone?: string;
  /** Which purposes have SMS consent on record. */
  consent: ("service" | "feedback" | "marketing")[];
  optedOut?: boolean;
};

export const SAMPLE_CONTACTS: SampleContact[] = [
  {
    key: "maya",
    kind: "patient",
    firstName: "Maya",
    lastName: "Okafor",
    phone: "+13125550142",
    email: "maya.okafor@example.com",
    consent: ["service", "feedback", "marketing"],
  },
  {
    key: "luis",
    kind: "patient",
    firstName: "Luis",
    lastName: "Ferreira",
    phone: "+13125550118",
    consent: ["service", "feedback"],
  },
  {
    key: "hannah",
    kind: "patient",
    firstName: "Hannah",
    lastName: "Lindqvist",
    phone: "+13125550127",
    consent: ["service", "feedback", "marketing"],
  },
  {
    key: "devon",
    kind: "patient",
    firstName: "Devon",
    lastName: "Price",
    phone: "+13125550133",
    consent: ["service", "feedback", "marketing"],
    optedOut: true,
  },
  {
    key: "amara",
    kind: "patient",
    firstName: "Amara",
    lastName: "Singh",
    phone: "+13105550161",
    timezone: "America/Los_Angeles",
    consent: ["service", "feedback", "marketing"],
  },
  {
    key: "teresa",
    kind: "patient",
    firstName: "Teresa",
    lastName: "Mbeki",
    phone: "+13125550175",
    consent: ["service", "feedback"],
  },
  {
    key: "owen",
    kind: "lead",
    firstName: "Owen",
    lastName: "Gallagher",
    phone: "+13125550186",
    consent: ["service"],
  },
  {
    key: "sofia",
    kind: "lead",
    firstName: "Sofia",
    lastName: "Reyes",
    phone: "+13125550191",
    consent: [],
  },
  {
    key: "grace",
    kind: "patient",
    firstName: "Grace",
    lastName: "Holloway",
    phone: "+13125550109",
    consent: ["service", "feedback", "marketing"],
  },
  {
    key: "ken",
    kind: "patient",
    firstName: "Ken",
    lastName: "Watanabe",
    phone: "+13125550154",
    consent: ["service"],
  },
];
