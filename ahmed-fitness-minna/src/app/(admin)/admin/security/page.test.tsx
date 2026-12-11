import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderPage } from "@/test/render-page";
import AdminSecurityPage from "./page";

class Redirect extends Error {
  constructor(public readonly to: string) {
    super(`redirect:${to}`);
  }
}

const state = vi.hoisted(() => ({
  actor: null as {
    userId: string;
    name: string;
    email: string;
    role: string;
    permissions: string[];
    twoFactorEnabled: boolean;
    emailVerified: boolean;
    twoFactorMethod?: "totp" | "otp" | null;
  } | null,
  method: null as "totp" | "otp" | null,
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
vi.mock("@/server/authz", () => ({
  requirePageActor: async () => {
    if (!state.actor) throw new Redirect("/login");
    return state.actor;
  },
  isPrivilegedRole: (role: string) => role === "Owner" || role === "Administrator",
}));
vi.mock("@/server/content", () => ({
  getContent: async () => ({ brand: { name: "LAMAR FITNESS" } }),
}));
vi.mock("@/server/two-factor-policy", () => ({
  resolveSecondFactorMethod: async () => state.method,
}));

/**
 * The settings panel and the enrolment gate are the two things a visitor can end
 * up looking at, so each is replaced by a marker that names it. Asserting on the
 * markers is what pins the regression: the page used to redirect a satisfied
 * administrator away to `/admin` and show a login-shaped gate to everyone else.
 */
vi.mock("@/components/admin/AdminSecuritySettings", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    AdminSecuritySettings: (props: { secondFactorMethod: string; email: string }) =>
      createElement(
        "div",
        { "data-marker": "security-settings" },
        createElement("span", null, props.secondFactorMethod),
        createElement("span", null, props.email),
      ),
  };
});
vi.mock("@/components/auth/AuthFrame", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    AuthFrame: ({ children }: { children: ReactNode }) =>
      createElement("div", { "data-marker": "auth-frame" }, children),
  };
});
vi.mock("@/components/auth/AuthPanel", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    AuthPanel: ({ children }: { children: ReactNode }) =>
      createElement("div", { "data-marker": "auth-panel" }, children),
  };
});
vi.mock("@/components/auth/AuthForms", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    MfaSetupForm: ({ appName }: { appName: string }) =>
      createElement("div", { "data-marker": "mfa-setup" }, appName),
  };
});

function staff(overrides: Partial<typeof state.actor> = {}) {
  state.actor = {
    userId: "admin-1",
    name: "Amina Yusuf",
    email: "owner@example.test",
    role: "Administrator",
    permissions: [],
    twoFactorEnabled: true,
    emailVerified: true,
    ...overrides,
  };
}

async function captureRedirect(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    if (error instanceof Redirect) return error.to;
    throw error;
  }
}

beforeEach(() => {
  state.actor = null;
  state.method = null;
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "true");
  vi.stubEnv("GYM_NAME", "");
});

describe("/admin/security", () => {
  it("keeps an unauthenticated visitor out", async () => {
    expect(await captureRedirect(AdminSecurityPage)).toBe("/login");
  });

  it("sends an authenticated non-administrator to the dashboard", async () => {
    staff({ role: "Member", twoFactorEnabled: false });

    expect(await captureRedirect(AdminSecurityPage)).toBe("/dashboard");
  });

  it("opens the settings page for an administrator whose second factor is satisfied", async () => {
    staff();
    state.method = "totp";

    const html = await renderPage(await AdminSecurityPage());

    expect(html).toContain('data-marker="security-settings"');
    expect(html).toContain("totp");
    expect(html).not.toContain('data-marker="auth-frame"');
  });

  it("does not bounce a satisfied administrator anywhere else on refresh or direct visit", async () => {
    staff();
    state.method = "totp";

    // The route is rendered twice from the same state: a refresh and a direct
    // navigation must reach the same page rather than trading redirects.
    expect(await captureRedirect(AdminSecurityPage)).toBeNull();
    expect(await captureRedirect(AdminSecurityPage)).toBeNull();
  });

  it("holds an administrator who only holds emailed codes on the enrolment gate", async () => {
    staff({ twoFactorMethod: "otp" });
    state.method = "otp";

    const html = await renderPage(await AdminSecurityPage());

    expect(html).toContain('data-marker="auth-frame"');
    expect(html).toContain('data-marker="mfa-setup"');
    expect(html).not.toContain('data-marker="security-settings"');
  });

  it("never redirects the enrolment gate away to the dashboard", async () => {
    staff({ twoFactorMethod: "otp" });
    state.method = "otp";

    expect(await captureRedirect(AdminSecurityPage)).toBeNull();
  });

  it("opens the settings page when staff enforcement is switched off", async () => {
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "");
    staff({ twoFactorEnabled: false });
    state.method = null;

    const html = await renderPage(await AdminSecurityPage());

    expect(html).toContain('data-marker="security-settings"');
    expect(html).toContain("none");
  });

  it("names the gym in the enrolment gate rather than the configured brand", async () => {
    vi.stubEnv("GYM_NAME", "Minna Strength Club");
    staff({ twoFactorMethod: "otp" });
    state.method = "otp";

    const html = await renderPage(await AdminSecurityPage());

    expect(html).toContain("Minna Strength Club");
  });
});