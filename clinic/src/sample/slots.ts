import type { SlotDay } from "@/ui/SlotPicker";

/** Static sample availability for the kit. Real availability arrives with Phase 1. */
export const SAMPLE_DAYS: SlotDay[] = [
  { id: "2026-03-10", weekday: "Tue", date: "10", month: "March", times: [] },
  {
    id: "2026-03-11",
    weekday: "Wed",
    date: "11",
    month: "March",
    times: [480, 570, 675, 780, 945],
  },
  {
    id: "2026-03-12",
    weekday: "Thu",
    date: "12",
    month: "March",
    times: [570, 615, 840, 990, 1035, 1080],
  },
  { id: "2026-03-13", weekday: "Fri", date: "13", month: "March", times: [525, 750] },
  {
    id: "2026-03-14",
    weekday: "Sat",
    date: "14",
    month: "March",
    times: [540, 585, 630],
  },
  {
    id: "2026-03-16",
    weekday: "Mon",
    date: "16",
    month: "March",
    times: [480, 600, 960],
  },
  { id: "2026-03-17", weekday: "Tue", date: "17", month: "March", times: [660, 915] },
];
