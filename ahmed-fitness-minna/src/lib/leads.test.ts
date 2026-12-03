import { describe, expect, it } from "vitest";
import {
  createLeadSchema,
  fieldErrors,
  getClientIp,
  normalizePhone,
  PHONE_ERROR,
} from "./leads";

const interests = ["basic", "premium", "general-enquiry"];

function parseLead(input: Record<string, unknown>) {
  return createLeadSchema(interests).safeParse(input);
}

describe("normalizePhone", () => {
  it.each([
    ["0801 234 5678", "+2348012345678"],
    ["0801-234-5678", "+2348012345678"],
    ["(0801) 234 5678", "+2348012345678"],
    ["2348012345678", "+2348012345678"],
    ["+234 801 234 5678", "+2348012345678"],
    ["+44 20 7946 0958", "+442079460958"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(["", "   ", "0801234567", "080123456789", "abc", "0801 234 567a", "+", "12345"])(
    "rejects %s",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );
});

describe("createLeadSchema", () => {
  it("normalizes a complete lead", () => {
    const result = parseLead({
      name: "  Ada Okafor  ",
      phone: "0801 234 5678",
      email: "  ada@example.com ",
      interest: "premium",
      message: "  I have never lifted before.  ",
      website: "",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        name: "Ada Okafor",
        phone: "+2348012345678",
        email: "ada@example.com",
        interest: "premium",
        message: "I have never lifted before.",
        website: "",
      });
    }
  });

  it("treats empty optional fields as absent", () => {
    const result = parseLead({
      name: "Ada Okafor",
      phone: "0801 234 5678",
      email: "   ",
      interest: "general-enquiry",
      message: "",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBeUndefined();
      expect(result.data.message).toBeUndefined();
    }
  });

  it("rejects short names, bad phones and unknown plans", () => {
    const result = parseLead({
      name: "A",
      phone: "123",
      interest: "gold",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = fieldErrors(result.error);
      expect(errors.name).toMatch(/at least 2 characters/i);
      expect(errors.phone).toBe(PHONE_ERROR);
      expect(errors.interest).toMatch(/options in the list/i);
    }
  });

  it("rejects invalid email addresses and overlong messages", () => {
    const result = parseLead({
      name: "Ada Okafor",
      phone: "0801 234 5678",
      email: "not-an-email",
      interest: "basic",
      message: "x".repeat(801),
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = fieldErrors(result.error);
      expect(errors.email).toMatch(/valid email/i);
      expect(errors.message).toMatch(/800 characters/i);
    }
  });

  it("rejects a filled honeypot", () => {
    const result = parseLead({
      name: "Ada Okafor",
      phone: "0801 234 5678",
      interest: "basic",
      website: "https://spam.example",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrors(result.error).website).toMatch(/empty/i);
    }
  });

  it("keeps only the first message per field", () => {
    const result = parseLead({ name: "", phone: "", interest: "basic" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = fieldErrors(result.error);
      expect(Object.keys(errors).sort()).toEqual(["name", "phone"]);
      expect(errors.name).toBe("Enter your full name, at least 2 characters.");
    }
  });
});

describe("getClientIp", () => {
  it("uses the first forwarded address", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.2" });
    expect(getClientIp(headers)).toBe("203.0.113.9");
  });

  it("falls back to x-real-ip and then unknown", () => {
    expect(getClientIp(new Headers({ "x-real-ip": "198.51.100.4" }))).toBe("198.51.100.4");
    expect(getClientIp(new Headers())).toBe("unknown");
  });
});
