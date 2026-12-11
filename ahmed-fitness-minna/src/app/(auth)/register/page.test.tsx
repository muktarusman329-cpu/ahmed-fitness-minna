import { describe, expect, it, vi } from "vitest";
import { makeSiteContent } from "@/test/site-content";
import { renderPage } from "@/test/render-page";

// AuthPanel reads the branded copy the panel is built from.
vi.mock("@/server/content", async () => {
  const actual = await vi.importActual<typeof import("@/server/content")>("@/server/content");
  return { ...actual, getContent: vi.fn(async () => makeSiteContent()) };
});

vi.mock("@/components/auth/AuthForms", () => ({
  // The real form talks to Better Auth; this page test only watches the destination it is handed.
  RegisterForm: ({ redirectTo }: { redirectTo: string }) => (
    <a href={redirectTo}>after sign-up</a>
  ),
}));

import RegisterPage from "./page";

const PLAN = "a".repeat(24);

async function redirectTo(searchParams: Record<string, string | string[]>) {
  const html = await renderPage(
    await RegisterPage({ searchParams: Promise.resolve(searchParams) }),
  );
  return html.match(/href="([^"]+)">after sign-up/)?.[1] ?? "";
}

describe("/register sign-up destination", () => {
  it("carries the chosen plan into the member workspace", async () => {
    expect(await redirectTo({ next: "/membership", plan: PLAN })).toBe(`/membership?plan=${PLAN}`);
  });

  it("drops a plan parameter that is not a published plan identifier", async () => {
    expect(await redirectTo({ next: "/membership", plan: "https://evil.test/x" })).toBe("/membership");
    expect(await redirectTo({ next: "/membership", plan: "monthly" })).toBe("/membership");
  });

  it("does not attach a plan to a destination that cannot read one", async () => {
    expect(await redirectTo({ next: "/account", plan: PLAN })).toBe("/account");
    expect(await redirectTo({ plan: PLAN })).toBe("/dashboard");
  });

  it("still refuses an off-site next path", async () => {
    expect(await redirectTo({ next: "//evil.test", plan: PLAN })).toBe("/dashboard");
  });

  it("uses the first value when a parameter is repeated", async () => {
    expect(await redirectTo({ next: ["/membership", "/account"], plan: [PLAN, "b".repeat(24)] })).toBe(
      `/membership?plan=${PLAN}`,
    );
  });
});
