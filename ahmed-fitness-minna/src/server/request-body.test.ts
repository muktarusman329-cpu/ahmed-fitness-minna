import { describe, expect, it } from "vitest";
import { readBoundedJson } from "./request-body";

describe("bounded JSON request reader", () => {
  it("parses valid JSON within the byte limit", async () => {
    const request = new Request("https://example.test", {
      method: "POST",
      body: JSON.stringify({ memberNumber: "AF-000001" }),
    });

    await expect(readBoundedJson(request, 128)).resolves.toEqual({
      ok: true,
      value: { memberNumber: "AF-000001" },
    });
  });

  it("rejects oversized streaming bodies and malformed JSON", async () => {
    const oversized = new Request("https://example.test", {
      method: "POST",
      body: JSON.stringify({ value: "x".repeat(64) }),
    });
    const malformed = new Request("https://example.test", {
      method: "POST",
      body: "{invalid",
    });

    await expect(readBoundedJson(oversized, 32)).resolves.toMatchObject({
      ok: false,
      status: 413,
    });
    await expect(readBoundedJson(malformed, 32)).resolves.toMatchObject({
      ok: false,
      status: 400,
    });
  });
});
