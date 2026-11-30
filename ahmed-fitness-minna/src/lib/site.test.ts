import { afterEach, describe, expect, it, vi } from "vitest";
import { getSiteUrl, getWhatsAppHref } from "./site";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getSiteUrl", () => {
  it("uses NEXT_PUBLIC_SITE_URL without a trailing slash", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", " https://gym.example/ ");
    expect(getSiteUrl()).toBe("https://gym.example");
  });

  it("falls back to the template domain", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(getSiteUrl()).toBe("https://example.com");
  });
});

describe("getWhatsAppHref", () => {
  it("keeps digits and encodes the message", () => {
    expect(getWhatsAppHref("+234 800 000 0000", "Hi Coach, I'd like a trial")).toBe(
      "https://wa.me/2348000000000?text=Hi%20Coach%2C%20I'd%20like%20a%20trial",
    );
  });

  it("returns null when there is no number", () => {
    expect(getWhatsAppHref("", "Hello")).toBeNull();
    expect(getWhatsAppHref("+ - ()", "Hello")).toBeNull();
  });
});
