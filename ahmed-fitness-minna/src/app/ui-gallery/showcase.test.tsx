import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GalleryShowcase } from "@/app/ui-gallery/showcase";
import { ToastProvider } from "@/components/ui/ToastProvider";

const html = renderToStaticMarkup(
  <ToastProvider>
    <GalleryShowcase />
  </ToastProvider>,
);

/**
 * The gallery is the reference a contributor copies from, so a broken wiring there is worse than a
 * broken wiring on one screen. Any id an attribute points at must exist in the same document.
 */
function danglingReferences(markup: string): string[] {
  const ids = new Set([...markup.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const missing: string[] = [];
  for (const attribute of ["aria-describedby", "aria-labelledby", "aria-controls", "for"]) {
    for (const match of markup.matchAll(new RegExp(`\\b${attribute}="([^"]+)"`, "g"))) {
      for (const id of match[1].split(/\s+/).filter(Boolean)) {
        if (!ids.has(id)) missing.push(`${attribute}="${id}"`);
      }
    }
  }
  return missing;
}

describe("component gallery markup", () => {
  it("resolves every id an attribute points at", () => {
    expect(danglingReferences(html)).toEqual([]);
  });

  it("shows every button variant, size and state", () => {
    for (const variant of ["primary", "secondary", "ghost", "accent", "danger", "link"]) {
      expect(html).toContain(`btn--${variant}`);
    }
    for (const size of ["btn--large", "btn--compact", "btn--icon", "btn--full"]) {
      expect(html).toContain(size);
    }
    expect(html.match(/<button[^>]+disabled/g)?.length ?? 0).toBeGreaterThan(1);
    expect(html).toContain("target=\"_blank\"");
  });

  it("shows every badge tone and feedback tone", () => {
    for (const tone of [
      "neutral",
      "primary",
      "accent",
      "success",
      "warning",
      "danger",
      "info",
      "active",
      "pending",
      "expired",
      "suspended",
    ]) {
      expect(html).toContain(`badge--${tone}`);
    }
    for (const tone of ["success", "error", "warning", "info"]) {
      expect(html).toContain(`feedback--${tone}`);
    }
  });

  it("shows every empty-state shape", () => {
    for (const modifier of [
      "empty-state--compact",
      "empty-state--inset",
      "empty-state--plain",
      "empty-state--center",
      "empty-state--accent",
      "empty-state--warning",
      "empty-state__icon",
      "empty-state__action",
    ]) {
      expect(html).toContain(modifier);
    }
    expect(html).toContain("<h4");
  });

  it("labels every scrollable region and tab panel", () => {
    const regions = [...html.matchAll(/role="region"[^>]*>/g)].length;
    expect(regions).toBeGreaterThanOrEqual(4); // three table variants plus the toast region
    expect(html.match(/role="tabpanel"/g)).toHaveLength(3);
    expect(html.match(/aria-controls=/g)).toHaveLength(3);
    expect(html).toContain('aria-sort="none"');
  });

  it("names every control, so the gallery never models an unlabeled input", () => {
    const labelled = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map((match) => match[1]));
    const unnamed: string[] = [];
    for (const match of html.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
      const id = match[0].match(/\bid="([^"]+)"/)?.[1];
      if (!/aria-label="[^"]+"/.test(match[0]) && !(id && labelled.has(id))) {
        unnamed.push(match[0].slice(0, 70));
      }
    }
    expect(unnamed).toEqual([]);
  });

  it("announces loading regions without narrating the shapes", () => {
    expect(html.match(/data-skeleton="gallery-[a-z]+"/g)).toHaveLength(3);
    expect(html.match(/aria-busy="true"/g)?.length).toBeGreaterThan(0);
    expect(html).toContain('class="sk-surface" aria-hidden="true"');
  });

  it("reserves image space and keeps the fallback named", () => {
    expect(html).toContain("aspect-ratio:1916 / 474");
    expect(html).toContain('data-state="idle"');
    expect(html.match(/data-smart-image/g)).toHaveLength(2);
  });
});
