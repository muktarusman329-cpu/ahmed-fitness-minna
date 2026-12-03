import { describe, expect, it } from "vitest";
import { assertProductionConfiguration } from "./production-config";

const productionEnv = {
  NODE_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://gym.example.test",
  BETTER_AUTH_URL: "https://gym.example.test",
  BETTER_AUTH_SECRET: "x".repeat(32),
};

describe("assertProductionConfiguration", () => {
  it("accepts a complete production configuration", () => {
    expect(() => assertProductionConfiguration(productionEnv)).not.toThrow();
  });

  it("does not require production settings outside production", () => {
    expect(() => assertProductionConfiguration({ NODE_ENV: "development" })).not.toThrow();
  });

  it("lists every missing production value in one clear error", () => {
    expect(() =>
      assertProductionConfiguration({ NODE_ENV: "production" }),
    ).toThrow(/NEXT_PUBLIC_SITE_URL is required[\s\S]*BETTER_AUTH_URL is required[\s\S]*BETTER_AUTH_SECRET is required/);

    try {
      assertProductionConfiguration({ NODE_ENV: "production" });
    } catch (error) {
      expect((error as Error).message).toMatch(/Localhost fallbacks are disabled/);
    }
  });

  it("rejects non-HTTPS and malformed URLs", () => {
    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        NEXT_PUBLIC_SITE_URL: "http://gym.example.test",
      }),
    ).toThrow(/NEXT_PUBLIC_SITE_URL must use HTTPS/);

    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        BETTER_AUTH_URL: "not a url",
      }),
    ).toThrow(/BETTER_AUTH_URL must be a valid absolute URL/);
  });

  it("rejects a short auth secret", () => {
    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        BETTER_AUTH_SECRET: "too-short",
      }),
    ).toThrow(/BETTER_AUTH_SECRET must be at least 32 characters/);
  });
});
