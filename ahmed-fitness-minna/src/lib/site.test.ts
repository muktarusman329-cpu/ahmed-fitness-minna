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

  it("uses a local URL in development when no canonical URL is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(getSiteUrl()).toBe("http://localhost:3000");
  });

  it("fails clearly in production when no canonical URL is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getSiteUrl()).toThrow(/NEXT_PUBLIC_SITE_URL is required in production/);
  });
});

describe("getWhatsAppHref", () => {
  it("keeps digits and encodes the message", () => {
    expect(getWhatsAppHref("+234 801 234 5678", "Hello LAMAR FITNESS")).toBe(
      "https://wa.me/2348012345678?text=Hello%20LAMAR%20FITNESS",
    );
  });

  it("returns null when there is no number", () => {
    expect(getWhatsAppHref("", "Hello")).toBeNull();
    expect(getWhatsAppHref("+ - ()", "Hello")).toBeNull();
  });
});
