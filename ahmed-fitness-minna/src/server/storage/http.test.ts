import { describe, expect, it } from "vitest";
import { readMultipart } from "@/server/storage/http";

function uploadForm(file: File, fields: Record<string, string> = {}): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append("file", file);
  return form;
}

function post(body: BodyInit, headers?: HeadersInit): Request {
  return new Request("http://localhost/api/storage/images", {
    method: "POST",
    body,
    headers,
  });
}

describe("readMultipart", () => {
  it("returns the file and text fields", async () => {
    const request = post(
      uploadForm(new File([Buffer.from("image-data")], "photo.png"), {
        purpose: "member-profile",
      }),
    );
    const { file, fields } = await readMultipart(request, 1024);
    expect(file.name).toBe("photo.png");
    expect(file.size).toBe(10);
    expect(fields.get("purpose")).toBe("member-profile");
  });

  it("rejects non-multipart requests", async () => {
    const request = post("{}", { "content-type": "application/json" });
    await expect(readMultipart(request, 1024)).rejects.toMatchObject({ status: 400 });
  });

  it("rejects a request whose declared length exceeds the limit", async () => {
    const request = post("", {
      "content-type": "multipart/form-data; boundary=test",
      "content-length": "999999999",
    });
    await expect(readMultipart(request, 1024)).rejects.toMatchObject({ status: 413 });
  });

  it("rejects a request without a file field", async () => {
    const form = new FormData();
    form.append("purpose", "member-profile");
    await expect(readMultipart(post(form), 1024)).rejects.toMatchObject({ status: 400 });
  });

  it("rejects empty files", async () => {
    const request = post(uploadForm(new File([], "empty.png")));
    await expect(readMultipart(request, 1024)).rejects.toMatchObject({ status: 400 });
  });

  it("rejects files above the per-file limit", async () => {
    const request = post(uploadForm(new File([new Uint8Array(2048)], "large.png")));
    await expect(readMultipart(request, 1024)).rejects.toMatchObject({ status: 413 });
  });
});
