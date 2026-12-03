/**
 * Checklists ticked per clinic in the hub. Each item points at the SOP line it comes from
 * (`sopText`), and a test checks those lines still exist, so the hub and docs/SOPs.md can't
 * drift apart.
 */
export interface ChecklistItem {
  id: string;
  label: string;
  /** A phrase that must appear in the SOP section, or null for setup steps from the docs. */
  sopText: string | null;
}

export interface Checklist {
  id: "discovery" | "cobuild" | "golive";
  title: string;
  sop: string;
  /** For grouping on screen. */
  groups: { title: string; items: ChecklistItem[] }[];
}

export const CHECKLISTS: Checklist[] = [
  {
    id: "discovery",
    title: "Discovery call",
    sop: "SOP 7",
    groups: [
      {
        title: "During the call",
        items: [
          { id: "discovery.needs", label: "Asked how patients reach them, who answers WhatsApp, and after hours", sopText: "Ask how new patients reach the clinic today" },
          { id: "discovery.numbers", label: "Got new patients a month and first-visit value; updated the audit", sopText: "Ask how many new patients come each month" },
          { id: "discovery.leak", label: "Showed the biggest leak with its evidence", sopText: "Show the audit: the biggest leak first" },
          { id: "discovery.demo", label: "Owner booked on their own phone and tapped Prices", sopText: "the owner scans the QR code and books a visit on their own phone" },
          { id: "discovery.frontdesk", label: "Showed the new-booking email and the front-desk screen", sopText: "Show the front-desk side" },
          { id: "discovery.cobuild", label: "Explained the co-build", sopText: "Explain the co-build" },
          { id: "discovery.close", label: "Agreed the price, booked the co-build call, sent the SOP 5 list", sopText: "Agree the price (setup fee and monthly fee) and book the co-build call" },
        ],
      },
    ],
  },
  {
    id: "cobuild",
    title: "Co-build",
    sop: "SOP 5",
    groups: [
      {
        title: "Before the call: they send",
        items: [
          { id: "cobuild.logo", label: "Logo, name, area and full address", sopText: "Logo (SVG or PNG)" },
          { id: "cobuild.photos", label: "Their own photos: one for the top, one per treatment", sopText: "Their own photos (no stock)" },
          { id: "cobuild.numbers", label: "WhatsApp Business and main phone number", sopText: "WhatsApp Business number and main phone number" },
          { id: "cobuild.services", label: "Services with prices and durations", sopText: "Services with prices" },
          { id: "cobuild.hours", label: "Opening hours for each day", sopText: "Opening hours for each day" },
          { id: "cobuild.offer", label: "The offer for the top and its end date", sopText: "The offer they want at the top" },
          { id: "cobuild.reviews", label: "Google review link, rating and count", sopText: "Their Google review link" },
          { id: "cobuild.privacy", label: "Who handles privacy requests", sopText: "Who handles privacy requests" },
          { id: "cobuild.faqs", label: "5 common patient questions and answers", sopText: "5 common patient questions" },
        ],
      },
      {
        title: "During the call",
        items: [
          { id: "cobuild.demo", label: "Showed the demo and booked a test visit", sopText: "Show the generic demo" },
          { id: "cobuild.copy", label: "Copied the demo config to their clinic file", sopText: "Copy `src/config/clients/demo-dental.ts`" },
          { id: "cobuild.replace", label: "Replaced every [DEMO DATA] line, colours, photos, mode live", sopText: "Replace every line marked `[DEMO DATA]`" },
          { id: "cobuild.register", label: "Registered the file", sopText: "Register the file in `src/config/clients/index.ts`" },
          { id: "cobuild.preview", label: "Previewed it and walked through a booking", sopText: "Preview it locally" },
        ],
      },
    ],
  },
  {
    id: "golive",
    title: "Go-live",
    sop: "SOP 5",
    groups: [
      {
        title: "After the call",
        items: [
          { id: "golive.project", label: "Vercel project with CLIENT_ID, DATABASE_URL, DESK_PIN and CRON_SECRET", sopText: "Create a Vercel project for the clinic" },
          { id: "golive.tables", label: "Database tables created (first production deploy)", sopText: "The tables are created on the first production deploy" },
          { id: "golive.testbooking", label: "Test booking from your phone arrived", sopText: "Book a test visit with your own phone on the live link" },
          { id: "golive.terms", label: "Handoff terms agreed and recorded on the clinic", sopText: "Agree the handoff terms" },
          { id: "golive.training", label: "Front desk trained on SOPs 1–4", sopText: "Train the front desk on SOPs 1–4" },
        ],
      },
      {
        title: "WhatsApp and email (docs/whatsapp-templates.md)",
        items: [
          { id: "golive.template", label: "Confirmation template approved by Meta", sopText: null },
          { id: "golive.templates", label: "Booked, reminder, missed-visit, thank-you, review-reminder and recall templates approved", sopText: null },
          { id: "golive.keys", label: "WhatsApp keys, app secret and verify token in Vercel", sopText: null },
          { id: "golive.webhook", label: "Webhook verified and subscribed to messages", sopText: null },
          { id: "golive.email", label: "Front-desk email set (Resend key and alert email)", sopText: null },
          { id: "golive.nohub", label: "No AGENCY_PIN on the clinic's project (hub stays off there)", sopText: null },
          { id: "golive.desk", label: "Front desk signed in to /desk on their own phone or tablet", sopText: null },
          { id: "golive.cron", label: "Daily messages ran the next morning (Vercel → Cron Jobs log)", sopText: null },
        ],
      },
    ],
  },
];

export const ALL_ITEMS = CHECKLISTS.flatMap((c) => c.groups.flatMap((g) => g.items));
export const ITEM_IDS = new Set(ALL_ITEMS.map((i) => i.id));

export function progress(checklist: Checklist, ticks: Record<string, string>): { done: number; total: number } {
  const items = checklist.groups.flatMap((g) => g.items);
  return { done: items.filter((i) => ticks[i.id]).length, total: items.length };
}
