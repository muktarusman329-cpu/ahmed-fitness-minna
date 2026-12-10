import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

type LoadingModule = { default: ComponentType };

declare global {
  interface ImportMeta {
    glob: (pattern: string, options: { eager: true }) => Record<string, LoadingModule>;
  }
}

const loadingModules = import.meta.glob("../../app/**/loading.tsx", { eager: true });

type RouteSkeleton = {
  file: string;
  region: string;
  shell?: "admin" | "member" | "role" | "reception" | "auth";
};

const routes: RouteSkeleton[] = [
  { file: "loading.tsx", region: "app-fallback" },
  { file: "(admin)/loading.tsx", region: "admin-fallback", shell: "admin" },
  { file: "(admin)/admin/loading.tsx", region: "admin-dashboard" },
  { file: "(admin)/admin/attendance/loading.tsx", region: "admin-attendance" },
  { file: "(admin)/admin/leads/loading.tsx", region: "admin-leads" },
  { file: "(admin)/admin/members/loading.tsx", region: "admin-members" },
  { file: "(admin)/admin/members/[userId]/loading.tsx", region: "admin-member-detail" },
  { file: "(admin)/admin/membership-plans/loading.tsx", region: "admin-membership-plans" },
  { file: "(admin)/admin/payments/loading.tsx", region: "admin-payments" },
  { file: "(admin)/admin/profile/loading.tsx", region: "admin-profile" },
  { file: "(admin)/admin/security/loading.tsx", region: "admin-security", shell: "auth" },
  { file: "(admin)/admin/settings/loading.tsx", region: "admin-settings" },
  { file: "(admin)/admin/settings/[section]/loading.tsx", region: "admin-settings-section" },
  { file: "(admin)/admin/staff/loading.tsx", region: "admin-staff" },
  { file: "(admin)/admin/subscriptions/loading.tsx", region: "admin-subscriptions" },
  { file: "(admin)/admin/trainers/loading.tsx", region: "admin-trainers" },
  { file: "(auth)/loading.tsx", region: "auth-login" },
  { file: "(auth)/login/loading.tsx", region: "auth-login" },
  { file: "(auth)/register/loading.tsx", region: "auth-register" },
  { file: "(auth)/forgot-password/loading.tsx", region: "auth-forgot-password" },
  { file: "(auth)/reset-password/loading.tsx", region: "auth-reset-password" },
  { file: "(auth)/activate/loading.tsx", region: "auth-activate" },
  { file: "(auth)/verify-email/loading.tsx", region: "auth-verify-email" },
  { file: "(marketing)/loading.tsx", region: "marketing-home" },
  { file: "(marketing)/about/loading.tsx", region: "marketing-about" },
  { file: "(marketing)/contact/loading.tsx", region: "marketing-contact" },
  { file: "(marketing)/faq/loading.tsx", region: "marketing-faq" },
  { file: "(marketing)/gallery/loading.tsx", region: "marketing-gallery" },
  { file: "(marketing)/join/loading.tsx", region: "marketing-join" },
  { file: "(marketing)/newsletter/confirm/loading.tsx", region: "marketing-newsletter-confirm" },
  { file: "(marketing)/newsletter/unsubscribe/loading.tsx", region: "marketing-newsletter-unsubscribe" },
  { file: "(marketing)/pricing/loading.tsx", region: "marketing-pricing" },
  { file: "(marketing)/privacy/loading.tsx", region: "marketing-privacy" },
  { file: "(marketing)/programs/loading.tsx", region: "marketing-programs" },
  { file: "(marketing)/programs/[slug]/loading.tsx", region: "marketing-program-detail" },
  { file: "(marketing)/schedule/loading.tsx", region: "marketing-schedule" },
  { file: "(marketing)/terms/loading.tsx", region: "marketing-terms" },
  { file: "(marketing)/trainers/loading.tsx", region: "marketing-trainers" },
  { file: "(marketing)/trainers/[slug]/loading.tsx", region: "marketing-trainer-detail" },
  { file: "(member)/loading.tsx", region: "member-fallback" },
  { file: "(member)/account/loading.tsx", region: "member-overview" },
  { file: "(member)/account/access/loading.tsx", region: "member-access" },
  { file: "(member)/account/profile/loading.tsx", region: "member-profile" },
  { file: "(member)/account/security/loading.tsx", region: "member-security" },
  { file: "(member)/account/training/loading.tsx", region: "member-training" },
  { file: "(member)/membership/loading.tsx", region: "member-membership" },
  { file: "(member)/membership/return/loading.tsx", region: "member-payment-return" },
  { file: "(reception)/loading.tsx", region: "reception-desk", shell: "reception" },
  { file: "(reception)/reception/loading.tsx", region: "reception-checkin" },
  { file: "(reception)/reception/profile/loading.tsx", region: "reception-profile" },
  { file: "(trainer)/loading.tsx", region: "role-fallback", shell: "role" },
  { file: "(trainer)/trainer/loading.tsx", region: "trainer-dashboard" },
  { file: "(trainer)/trainer/members/loading.tsx", region: "trainer-members" },
  { file: "(trainer)/trainer/members/[userId]/loading.tsx", region: "trainer-member-detail" },
  { file: "(trainer)/trainer/profile/loading.tsx", region: "trainer-profile" },
  { file: "(trainer)/trainer/training/plans/loading.tsx", region: "trainer-plans" },
  { file: "(trainer)/trainer/training/progress/loading.tsx", region: "trainer-progress" },
  { file: "(trainer)/trainer/training/schedule/loading.tsx", region: "trainer-schedule" },
];

const modulesByRelativePath = new Map(
  Object.entries(loadingModules).map(([path, loadingModule]) => [path.replace("../../app/", ""), loadingModule]),
);

describe("route-level loading skeletons", () => {
  it("covers every loading.tsx file with an explicit route skeleton", () => {
    expect(routes).toHaveLength(58);
    expect(modulesByRelativePath.size).toBe(routes.length);

    for (const route of routes) {
      expect(modulesByRelativePath.has(route.file), `missing module for ${route.file}`).toBe(true);
    }
  });

  it.each(routes)("$file renders its own $region skeleton", ({ file, region, shell }) => {
    const loadingModule = modulesByRelativePath.get(file);
    expect(loadingModule, `missing module for ${file}`).toBeDefined();

    const markup = renderToStaticMarkup(createElement(loadingModule!.default));

    expect(markup).toContain(`data-skeleton="${region}"`);
    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-busy="true"');
    if (shell) {
      expect(markup).toContain(`data-shell="${shell}"`);
    } else {
      expect(markup).not.toContain("data-shell=");
    }
  });

  it("keeps the navigation chrome at each workspace group boundary", () => {
    const admin = renderToStaticMarkup(createElement(modulesByRelativePath.get("(admin)/loading.tsx")!.default));
    expect(admin).toContain('data-shell="admin"');
    expect(admin).toContain("admin-sidebar");

    const role = renderToStaticMarkup(createElement(modulesByRelativePath.get("(trainer)/loading.tsx")!.default));
    expect(role).toContain('data-shell="role"');
    expect(role).toContain("role-workspace__sidebar");

    const reception = renderToStaticMarkup(createElement(modulesByRelativePath.get("(reception)/loading.tsx")!.default));
    expect(reception).toContain('data-shell="reception"');
    expect(reception).toContain("reception-shell__topbar");

    const member = renderToStaticMarkup(createElement(modulesByRelativePath.get("(member)/loading.tsx")!.default));
    expect(member).not.toContain("data-shell=");
  });

  it("does not duplicate navigation chrome inside persistent workspace boundaries", () => {
    const nested = [
      "(admin)/admin/payments/loading.tsx",
      "(admin)/admin/members/loading.tsx",
      "(member)/account/training/loading.tsx",
      "(member)/membership/loading.tsx",
      "(trainer)/trainer/training/plans/loading.tsx",
      "(reception)/reception/loading.tsx",
      "(reception)/reception/profile/loading.tsx",
    ];

    for (const file of nested) {
      const markup = renderToStaticMarkup(createElement(modulesByRelativePath.get(file)!.default));
      expect(markup, `${file} should render page content only`).not.toContain("data-shell=");
      expect(markup, `${file} should not duplicate the sidebar`).not.toContain("admin-sidebar");
      expect(markup, `${file} should not duplicate the sidebar`).not.toContain("member-workspace__sidebar");
      expect(markup, `${file} should not duplicate the sidebar`).not.toContain("role-workspace__sidebar");
      expect(markup, `${file} should not duplicate the topbar`).not.toContain("reception-shell__topbar");
    }
  });

  it("does not reuse one generic skeleton across unrelated pages", () => {
    const signatures = new Map<string, string>();

    for (const route of routes) {
      const loadingModule = modulesByRelativePath.get(route.file)!;
      const markup = renderToStaticMarkup(createElement(loadingModule.default));
      const body = markup.replace(/data-skeleton="[^"]+"/g, "");

      const existing = signatures.get(body);
      if (existing) {
        const family = (file: string) => file.split("/")[0];
        const sameFamily = family(existing) === family(route.file);
        expect(sameFamily, `${route.file} duplicates ${existing}`).toBe(true);
      } else {
        signatures.set(body, route.file);
      }
    }
  });
});
