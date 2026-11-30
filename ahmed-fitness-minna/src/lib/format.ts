import { dayNames } from "@/config/days";
import type { ScheduleSlot } from "@/config/schema";

const priceFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

export function formatNaira(value: number): string {
  return priceFormatter.format(value);
}

export function formatClockTime(value: string): string {
  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);
  const suffix = hour >= 12 ? "pm" : "am";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${minuteText} ${suffix}`;
}

export function formatDuration(minutes: number): string {
  return `${minutes} min`;
}

export type DayGroup = {
  day: (typeof dayNames)[number];
  slots: ScheduleSlot[];
};

export function groupScheduleByDay(slots: ScheduleSlot[]): DayGroup[] {
  return dayNames.map((day) => ({
    day,
    slots: slots
      .filter((slot) => slot.day === day)
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
  }));
}

export function uniqueClassTypes(slots: { programSlug: string }[]): string[] {
  return [...new Set(slots.map((slot) => slot.programSlug))].sort();
}
