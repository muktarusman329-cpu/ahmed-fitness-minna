import { describe, expect, it } from "vitest";
import {
  LEAD_MAX_BODY_BYTES,
  declaredLengthExceeds,
  readJsonBodyWithLimit,
} from "./request-body";

function jsonRequest(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/leads", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

describe("readJsonBodyWithLimit", () => {
  it("parses a body within the limit", async () => {
    const result = await readJsonBodyWithLimit(
      jsonRequest(JSON.stringify({ name: "Ada" })),
      LEAD_MAX_BODY_BYTES,
    );
    expect(result).toEqual({ ok: true, value: { name: "Ada" } });
  });

  it("rejects an oversized declared Content-Length without reading", () => {
    expect(
      declaredLengthExceeds(
        new Headers({ "content-length": String(LEAD_MAX_BODY_BYTES + 1) }),
        LEAD_MAX_BODY_BYTES,
      ),
    ).toBe(true);
    expect(
      declaredLengthExceeds(
        new Headers({ "content-length": "invalid" }),
        LEAD_MAX_BODY_BYTES,
      ),
    ).toBe(true);
    expect(
      declaredLengthExceeds(
        new Headers({ "content-length": String(LEAD_MAX_BODY_BYTES) }),
        LEAD_MAX_BODY_BYTES,
      ),
    ).toBe(false);
  });

  it("rejects a stream that exceeds the limit without a Content-Length", async () => {
    const request = jsonRequest("x".repeat(LEAD_MAX_BODY_BYTES + 1));
    expect(request.headers.get("content-length")).toBeNull();

    const result = await readJsonBodyWithLimit(request, LEAD_MAX_BODY_BYTES);
    expect(result).toEqual({ ok: false, reason: "too_large" });
  });

  it("rejects malformed and empty bodies", async () => {
    expect(await readJsonBodyWithLimit(jsonRequest("{not json"), 1024)).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(await readJsonBodyWithLimit(jsonRequest(""), 1024)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});
