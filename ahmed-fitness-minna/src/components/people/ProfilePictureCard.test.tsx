import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { privateStorageImagePath } from "@/config/storage";
import { ImageIcon } from "@/components/ui/Icons";
import { ProfilePictureCard } from "./ProfilePictureCard";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
const toast = vi.hoisted(() => ({ showToast: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/ui/ToastProvider", () => ({ useToast: () => toast }));

/**
 * The profile picture control used to be a `<label class="cms-link-button">` wrapping an
 * `<input type="file" hidden>`. That read as plain text rather than a button, and `hidden` removed
 * the input from the tab order, so a keyboard user could not open the picker at all. These
 * assertions lock the replacement: real button chrome, a visible glyph, and a focusable input.
 */

const MAX_BYTES = 5 * 1024 * 1024;

function renderCard(initialImage: string | null = null): string {
  return renderToStaticMarkup(
    createElement(ProfilePictureCard, {
      name: "Muktar Bello",
      email: "muktar@example.com",
      role: "Member",
      initialImage,
      maxBytes: MAX_BYTES,
    }),
  );
}

function fileInput(markup: string): string {
  const tag = /<input\b[^>]*type="file"[^>]*>/.exec(markup);
  expect(tag, "a file input is rendered").not.toBeNull();
  return tag![0];
}

describe("ProfilePictureCard upload control", () => {
  it("renders the picker as a button-styled control with an icon, not a text link", () => {
    const markup = renderCard();

    expect(markup).toContain('class="btn btn--secondary profile-picture-card__file"');
    expect(markup).not.toContain("cms-link-button");
    expect(markup).toContain("Upload photo");
    expect(markup).toContain(
      renderToStaticMarkup(createElement(ImageIcon, { size: "control" })),
    );
  });

  it("keeps the file input in the tab order so keyboard users can open the picker", () => {
    const input = fileInput(renderCard());

    // `hidden` is what made the previous control unreachable without a mouse.
    expect(input).not.toMatch(/\shidden[\s/>]/);
    expect(input).toContain("profile-picture-card__file-input");
    expect(input).toContain('accept="image/jpeg,image/png,image/webp"');
  });

  it("names the action after the state it acts on", () => {
    const withoutPicture = renderCard();
    expect(withoutPicture).toContain("Upload photo");
    expect(withoutPicture).not.toContain("Remove photo");
    expect(withoutPicture).not.toContain("<img");

    const withPicture = renderCard(privateStorageImagePath("asset-1234"));
    expect(withPicture).toContain("Change photo");
    expect(withPicture).toContain("Remove photo");
    expect(withPicture).toContain('alt="Muktar Bello profile picture"');
  });

  it("states the accepted formats and the size ceiling beside the control", () => {
    const markup = renderCard();

    expect(markup).toContain("JPEG, PNG or WebP up to 5 MB");
  });
});