import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  dismissToastItem,
  shouldSuppressDuplicateToast,
  ToastCard,
  ToastProvider,
  type ToastItem,
  type ToastVariant,
} from "@/components/ui/ToastProvider";

const variants: ToastVariant[] = ["success", "error", "warning", "info"];

function toast(variant: ToastVariant): ToastItem {
  return {
    id: 1,
    title: `${variant} title`,
    description: "A short notification description.",
    variant,
    duration: 4000,
  };
}

describe("toast notifications", () => {
  it.each(variants)("renders the %s variant with an accessible status and dismiss control", (variant) => {
    const html = renderToStaticMarkup(createElement(ToastCard, { toast: toast(variant), onDismiss: () => undefined }));
    expect(html).toContain(`toast--${variant}`);
    expect(html).toContain(variant === "error" ? 'role="alert"' : 'role="status"');
    expect(html).toContain(`${variant} title`);
    expect(html).toContain("A short notification description.");
    expect(html).toContain('aria-label="Dismiss notification"');
  });

  it("renders an optional action", () => {
    const item = { ...toast("info"), action: { label: "Review", onClick: () => undefined } };
    const html = renderToStaticMarkup(createElement(ToastCard, { toast: item, onDismiss: () => undefined }));
    expect(html).toContain(">Review</button>");
  });

  it("registers the notification area as a labelled live region", () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, null));
    expect(html).toContain('class="toast-region"');
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Notifications"');
    expect(html).toContain('aria-live="polite"');
  });

  it("suppresses identical notifications briefly and permits them again later", () => {
    const recent = new Map<string, number>();
    expect(shouldSuppressDuplicateToast(recent, "same", 1000)).toBe(false);
    expect(shouldSuppressDuplicateToast(recent, "same", 1500)).toBe(true);
    expect(shouldSuppressDuplicateToast(recent, "same", 2300)).toBe(false);
  });

  it("dismisses only the selected notification", () => {
    const items = [toast("success"), { ...toast("error"), id: 2 }];
    expect(dismissToastItem(items, 1).map((item) => item.id)).toEqual([2]);
  });
});
