import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  CloudinaryProviderError,
  deleteCloudinaryAsset,
  generatePrivateDownloadUrl,
  signCloudinaryParams,
  uploadCloudinaryBuffer,
} from "@/server/storage/cloudinary";

const config = {
  cloudName: "test-cloud",
  apiKey: "test-key",
  apiSecret: "test-secret",
};

describe("signCloudinaryParams", () => {
  it("sorts parameters and excludes transport-only fields", () => {
    const expected = createHash("sha1")
      .update("a=1&b=2&timestamp=3test-secret")
      .digest("hex");
    expect(
      signCloudinaryParams(
        { b: 2, api_key: "ignored", cloud_name: "ignored", a: 1, timestamp: 3 },
        config.apiSecret,
      ),
    ).toBe(expected);
  });
});

describe("uploadCloudinaryBuffer", () => {
  it("signs the upload and returns validated metadata", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body as FormData;
      expect(body.get("public_id")).toBe("ahmed-fitness/website/hero/abc");
      expect(body.get("type")).toBe("upload");
      expect(body.get("timestamp")).toBe("1000");
      expect(body.get("api_key")).toBe(config.apiKey);
      expect(body.get("signature")).toBe(
        signCloudinaryParams(
          { public_id: "ahmed-fitness/website/hero/abc", timestamp: 1000, type: "upload" },
          config.apiSecret,
        ),
      );
      return new Response(
        JSON.stringify({
          asset_id: "asset-1",
          public_id: "ahmed-fitness/website/hero/abc",
          secure_url:
            "https://res.cloudinary.com/test-cloud/image/upload/ahmed-fitness/website/hero/abc.webp",
          format: "webp",
          bytes: 1024,
          width: 1200,
          height: 800,
          resource_type: "image",
          type: "upload",
        }),
        { status: 200 },
      );
    });

    const result = await uploadCloudinaryBuffer({
      config,
      buffer: Buffer.from("image"),
      mimeType: "image/webp",
      publicId: "ahmed-fitness/website/hero/abc",
      resourceType: "image",
      deliveryType: "upload",
      timestamp: 1000,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      assetId: "asset-1",
      publicId: "ahmed-fitness/website/hero/abc",
      format: "webp",
      bytes: 1024,
      width: 1200,
      height: 800,
    });
  });

  it("accepts authenticated uploads without a delivery URL but requires one for public images", async () => {
    const rawFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          asset_id: "asset-raw",
          public_id: "ahmed-fitness/documents/membership/abc.pdf",
          format: "pdf",
          bytes: 10,
          resource_type: "raw",
          type: "authenticated",
        }),
        { status: 200 },
      ),
    );
    const raw = await uploadCloudinaryBuffer({
      config,
      buffer: Buffer.from("pdf"),
      mimeType: "application/pdf",
      publicId: "ahmed-fitness/documents/membership/abc.pdf",
      resourceType: "raw",
      deliveryType: "authenticated",
      timestamp: 1000,
      fetchImpl: rawFetch as unknown as typeof fetch,
    });
    expect(raw.secureUrl).toBe("");

    const privateImage = await uploadCloudinaryBuffer({
      config,
      buffer: Buffer.from("image"),
      mimeType: "image/webp",
      publicId: "ahmed-fitness/members/abc",
      resourceType: "image",
      deliveryType: "authenticated",
      timestamp: 1000,
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            asset_id: "asset-img",
            public_id: "ahmed-fitness/members/abc",
            format: "webp",
            bytes: 10,
            resource_type: "image",
            type: "authenticated",
          }),
          { status: 200 },
        )) as unknown as typeof fetch,
    });
    expect(privateImage.secureUrl).toBe("");

    await expect(
      uploadCloudinaryBuffer({
        config,
        buffer: Buffer.from("image"),
        mimeType: "image/webp",
        publicId: "ahmed-fitness/website/hero/abc",
        resourceType: "image",
        deliveryType: "upload",
        timestamp: 1000,
        fetchImpl: (async () =>
          new Response(
            JSON.stringify({
              asset_id: "asset-img",
              public_id: "ahmed-fitness/website/hero/abc",
              format: "webp",
              bytes: 10,
              resource_type: "image",
              type: "upload",
            }),
            { status: 200 },
          )) as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(CloudinaryProviderError);
  });

  it("surfaces provider failures without leaking response bodies", async () => {
    await expect(
      uploadCloudinaryBuffer({
        config,
        buffer: Buffer.from("image"),
        mimeType: "image/webp",
        publicId: "ahmed-fitness/website/hero/abc",
        resourceType: "image",
        deliveryType: "upload",
        timestamp: 1000,
        fetchImpl: (async () =>
          new Response("secret error detail", { status: 500 })) as unknown as typeof fetch,
      }),
    ).rejects.toThrow("Cloudinary rejected the upload.");
  });
});

describe("deleteCloudinaryAsset", () => {
  it("treats an already-missing asset as success", async () => {
    await expect(
      deleteCloudinaryAsset({
        config,
        publicId: "ahmed-fitness/website/hero/abc",
        resourceType: "image",
        deliveryType: "upload",
        timestamp: 1000,
        fetchImpl: (async () =>
          new Response(JSON.stringify({ result: "not found" }), { status: 200 })) as unknown as typeof fetch,
      }),
    ).resolves.toBeUndefined();
  });

  it("rejects when the provider does not confirm deletion", async () => {
    await expect(
      deleteCloudinaryAsset({
        config,
        publicId: "ahmed-fitness/website/hero/abc",
        resourceType: "image",
        deliveryType: "upload",
        timestamp: 1000,
        fetchImpl: (async () =>
          new Response(JSON.stringify({ result: "error" }), { status: 200 })) as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/did not confirm/i);
  });
});

describe("generatePrivateDownloadUrl", () => {
  it("signs public_id, format, type, timestamp and expiry", () => {
    const { url, expiresAt } = generatePrivateDownloadUrl({
      config,
      publicId: "ahmed-fitness/documents/membership/abc.pdf",
      format: "pdf",
      resourceType: "raw",
      deliveryType: "authenticated",
      ttlSeconds: 300,
      attachment: "membership.pdf",
      nowSeconds: 1000,
    });

    expect(expiresAt).toBe(1300);
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/v1_1/test-cloud/raw/download");
    expect(parsed.searchParams.get("public_id")).toBe(
      "ahmed-fitness/documents/membership/abc.pdf",
    );
    expect(parsed.searchParams.get("format")).toBe("pdf");
    expect(parsed.searchParams.get("type")).toBe("authenticated");
    expect(parsed.searchParams.get("timestamp")).toBe("1000");
    expect(parsed.searchParams.get("expires_at")).toBe("1300");
    expect(parsed.searchParams.get("attachment")).toBe("membership.pdf");

    const expectedSignature = signCloudinaryParams(
      {
        public_id: "ahmed-fitness/documents/membership/abc.pdf",
        format: "pdf",
        timestamp: 1000,
        type: "authenticated",
        expires_at: 1300,
        attachment: "membership.pdf",
      },
      config.apiSecret,
    );
    expect(parsed.searchParams.get("signature")).toBe(expectedSignature);
    expect(parsed.searchParams.get("api_key")).toBe(config.apiKey);
  });
});
