import { describe, expect, it } from "vitest";
import type { ScheduleSlot } from "@/config/schema";
import {
  formatClockTime,
  formatDuration,
  formatNaira,
  groupScheduleByDay,
  uniqueClassTypes,
} from "./format";

function slot(overrides: Partial<ScheduleSlot>): ScheduleSlot {
  return {
    id: "slot",
    programSlug: "strength",
    day: "Monday",
    startTime: "06:00",
    durationMinutes: 60,
    trainerSlug: "coach",
    womenOnly: false,
    notes: "",
    ...overrides,
  };
}

describe("formatNaira", () => {
  it("formats whole naira amounts with the naira symbol", () => {
    expect(formatNaira(18000)).toMatch(/₦\s?18,000/);
    expect(formatNaira(0)).toMatch(/₦\s?0/);
    expect(formatNaira(1250000)).toMatch(/₦\s?1,250,000/);
  });
});

describe("formatClockTime", () => {
  it.each([
    ["00:00", "12:00 am"],
    ["06:05", "6:05 am"],
    ["12:00", "12:00 pm"],
    ["18:30", "6:30 pm"],
    ["23:59", "11:59 pm"],
  ])("formats %s as %s", (input, expected) => {
    expect(formatClockTime(input)).toBe(expected);
  });
});

describe("formatDuration", () => {
  it("uses minutes", () => {
    expect(formatDuration(45)).toBe("45 min");
  });
});

describe("groupScheduleByDay", () => {
  it("returns all seven days in week order with sorted slots", () => {
    const groups = groupScheduleByDay([
      slot({ id: "late", day: "Monday", startTime: "18:00" }),
      slot({ id: "early", day: "Monday", startTime: "06:00" }),
      slot({ id: "wed", day: "Wednesday", startTime: "09:00" }),
    ]);

    expect(groups.map((group) => group.day)).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
    expect(groups[0].slots.map((item) => item.id)).toEqual(["early", "late"]);
    expect(groups[1].slots).toEqual([]);
    expect(groups[2].slots.map((item) => item.id)).toEqual(["wed"]);
  });

  it("does not mutate the input array", () => {
    const slots = [
      slot({ id: "late", startTime: "18:00" }),
      slot({ id: "early", startTime: "06:00" }),
    ];
    groupScheduleByDay(slots);
    expect(slots.map((item) => item.id)).toEqual(["late", "early"]);
  });
});

describe("uniqueClassTypes", () => {
  it("returns sorted, unique program slugs", () => {
    expect(
      uniqueClassTypes([
        { programSlug: "strength" },
        { programSlug: "hiit" },
        { programSlug: "strength" },
      ]),
    ).toEqual(["hiit", "strength"]);
  });
});
