import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderPage } from "@/test/render-page";
import AdminLayout from "./layout";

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

/**
 * The shell is the only thing that decides whether `/admin/security` is drawn
 * full-bleed like a sign-in page or inside the workspace. Recording the prop is
 * how the test proves a satisfied administrator is never wrapped in sign-in chrome.
 */
vi.mock("@/components/auth/DashboardShell", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    AdminWorkspaceShell: ({
      securityEnrollmentRequired,
      children,
    }: {
      securityEnrollmentRequired: boolean;
      children: ReactNode;
    }) =>
      createElement(
        "div",
        { "data-shell-enrollment": String(securityEnrollmentRequired) },
        children,
      ),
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
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "true");
});

describe("/admin workspace layout", () => {
  it("keeps an unauthenticated visitor out", async () => {
    expect(await captureRedirect(() => AdminLayout({ children: null }))).toBe("/login");
  });

  it("sends an authenticated non-administrator to the dashboard", async () => {
    staff({ role: "Trainer", twoFactorEnabled: false });

    expect(await captureRedirect(() => AdminLayout({ children: null }))).toBe("/dashboard");
  });

  it("draws the workspace around a satisfied administrator", async () => {
    staff();
    state.actor!.twoFactorMethod = "totp";

    const html = await renderPage(await AdminLayout({ children: null }));

    expect(html).toContain('data-shell-enrollment="false"');
  });

  it("holds an emailed-codes-only administrator on the enrolment gate", async () => {
    staff({ twoFactorMethod: "otp" });

    const html = await renderPage(await AdminLayout({ children: null }));

    expect(html).toContain('data-shell-enrollment="true"');
  });

  it("treats every privileged account as satisfied when enforcement is off", async () => {
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "");
    staff({ twoFactorEnabled: false });

    const html = await renderPage(await AdminLayout({ children: null }));

    expect(html).toContain('data-shell-enrollment="false"');
  });
});