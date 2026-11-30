import { describe, expect, it } from "vitest";
import { expandDayLabel } from "./jsonld";

describe("expandDayLabel", () => {
  it("returns a single day", () => {
    expect(expandDayLabel("Monday")).toEqual(["Monday"]);
    expect(expandDayLabel("  sunday ")).toEqual(["Sunday"]);
  });

  it("expands ranges", () => {
    expect(expandDayLabel("Monday to Friday")).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
    ]);
  });

  it("supports dashes and wraps around the week", () => {
    expect(expandDayLabel("Saturday - Sunday")).toEqual(["Saturday", "Sunday"]);
    expect(expandDayLabel("Saturday — Monday")).toEqual(["Saturday", "Sunday", "Monday"]);
  });

  it("returns nothing when the label cannot be understood", () => {
    expect(expandDayLabel("Weekdays")).toEqual([]);
    expect(expandDayLabel("Monday to Funday")).toEqual([]);
    expect(expandDayLabel("")).toEqual([]);
  });
});
