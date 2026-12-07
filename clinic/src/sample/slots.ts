import type { SlotDay } from "@/ui/SlotPicker";

/** Static sample availability for the kit. Real availability arrives with Phase 1. */
export const SAMPLE_DAYS: SlotDay[] = [
  { id: "2026-03-10", weekday: "Tue", date: "10", month: "March", times: [] },
  {
    id: "2026-03-11",
    weekday: "Wed",
    date: "11",
    month: "March",
    times: ["8:00", "9:30", "11:15", "1:00", "3:45"],
  },
  {
    id: "2026-03-12",
    weekday: "Thu",
    date: "12",
    month: "March",
    times: ["9:30", "10:15", "2:00", "4:30", "5:15", "6:00"],
  },
  { id: "2026-03-13", weekday: "Fri", date: "13", month: "March", times: ["8:45", "12:30"] },
  {
    id: "2026-03-14",
    weekday: "Sat",
    date: "14",
    month: "March",
    times: ["9:00", "9:45", "10:30"],
  },
  {
    id: "2026-03-16",
    weekday: "Mon",
    date: "16",
    month: "March",
    times: ["8:00", "10:00", "4:00"],
  },
  { id: "2026-03-17", weekday: "Tue", date: "17", month: "March", times: ["11:00", "3:15"] },
];
