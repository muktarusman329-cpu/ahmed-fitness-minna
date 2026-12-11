import { describe, expect, it } from "vitest";
import {
  assertProductionConfiguration,
  collectProductionConfigProblems,
} from "./production-config";

const productionEnv = {
  NODE_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://gym.example.test",
  BETTER_AUTH_URL: "https://gym.example.test",
  BETTER_AUTH_SECRET: "x".repeat(32),
  MONGODB_URI: "mongodb://127.0.0.1:27017",
  TRUSTED_PROXY_HOPS: "0",
  SMTP_HOST: "smtp.example.test",
  SMTP_PORT: "587",
  SMTP_USER: "mailer",
  SMTP_PASSWORD: "smtp-password-value",
  SMTP_FROM: "gym@example.test",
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

  it("requires an explicit proxy topology", () => {
    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        TRUSTED_PROXY_HOPS: undefined,
      }),
    ).toThrow(/TRUSTED_PROXY_HOPS must be set explicitly/);

    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        TRUSTED_PROXY_HOPS: "not-a-number",
      }),
    ).toThrow(/TRUSTED_PROXY_HOPS must be an integer/);
  });

  it("requires trusted proxy CIDRs when proxy hops are declared", () => {
    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        TRUSTED_PROXY_HOPS: "1",
      }),
    ).toThrow(/TRUSTED_PROXY_CIDRS is required/);

    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        TRUSTED_PROXY_HOPS: "1",
        TRUSTED_PROXY_CIDRS: "not-an-ip",
      }),
    ).toThrow(/TRUSTED_PROXY_CIDRS must contain only valid/);

    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        TRUSTED_PROXY_HOPS: "1",
        TRUSTED_PROXY_CIDRS: "10.0.0.0/8, 2001:db8::/32",
      }),
    ).not.toThrow();
  });

  it("forbids trusted proxy CIDRs without proxy hops", () => {
    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        TRUSTED_PROXY_HOPS: "0",
        TRUSTED_PROXY_CIDRS: "10.0.0.0/8",
      }),
    ).toThrow(/TRUSTED_PROXY_CIDRS must be empty when TRUSTED_PROXY_HOPS is 0/);
  });

  it("requires SMTP delivery configuration in production", () => {
    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        SMTP_HOST: undefined,
        SMTP_PORT: undefined,
        SMTP_USER: undefined,
        SMTP_PASSWORD: undefined,
        SMTP_FROM: undefined,
      }),
    ).toThrow(
      /SMTP_HOST is required[\s\S]*SMTP_PORT must be a valid[\s\S]*SMTP_USER is required[\s\S]*SMTP_PASSWORD is required[\s\S]*SMTP_FROM is required/,
    );
  });

  it("requires a MongoDB connection string in production", () => {
    expect(() =>
      assertProductionConfiguration({ ...productionEnv, MONGODB_URI: undefined }),
    ).toThrow(/MONGODB_URI is required/);
  });

  it("names the offending variable for every reported problem", () => {
    const problems = collectProductionConfigProblems({ NODE_ENV: "production" });
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(problem.variable).toBeTruthy();
      expect(problem.message).toContain(problem.variable);
    }
    expect(problems.map((problem) => problem.variable)).toContain("MONGODB_URI");
  });

  it("reports no problems outside production", () => {
    expect(collectProductionConfigProblems({ NODE_ENV: "development" })).toEqual([]);
    expect(collectProductionConfigProblems({})).toEqual([]);
  });

  it("rejects an all-traffic CIDR range instead of trusting every proxy", () => {
    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        TRUSTED_PROXY_HOPS: "1",
        TRUSTED_PROXY_CIDRS: "0.0.0.0/0",
      }),
    ).toThrow(/must not contain a \/0 range/);

    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        TRUSTED_PROXY_HOPS: "1",
        TRUSTED_PROXY_CIDRS: "173.245.48.0/20, ::/0",
      }),
    ).toThrow(/must not contain a \/0 range/);
  });

  it("accepts published Cloudflare ranges for a two-hop chain", () => {
    expect(() =>
      assertProductionConfiguration({
        ...productionEnv,
        TRUSTED_PROXY_HOPS: "2",
        TRUSTED_PROXY_CIDRS: "173.245.48.0/20, 103.21.244.0/22, 2400:cb00::/32",
      }),
    ).not.toThrow();
  });

  it("never echoes a configured value into the startup error", () => {
    const shortSecret = "S3cretValueNotLong";
    const credentialBearingUri = "mongodb://user:do-not-leak@db.example.test:27017/ahmed";
    let message = "";
    try {
      assertProductionConfiguration({
        ...productionEnv,
        BETTER_AUTH_SECRET: shortSecret,
        MONGODB_URI: credentialBearingUri,
        SMTP_PASSWORD: shortSecret,
      });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/BETTER_AUTH_SECRET must be at least 32 characters/);
    expect(message).not.toContain(shortSecret);
    expect(message).not.toContain("do-not-leak");
    expect(message).not.toContain(credentialBearingUri);
  });
});
