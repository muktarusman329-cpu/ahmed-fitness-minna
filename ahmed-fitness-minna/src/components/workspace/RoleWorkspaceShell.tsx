"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import {
  BuildingIcon,
  CalendarCheckIcon,
  CalendarIcon,
  ChartLineIcon,
  ClipboardListIcon,
  LayoutGridIcon,
  MenuIcon,
  UserIcon,
  UsersIcon,
} from "@/components/ui/Icons";
import { ProfileMenu } from "@/components/workspace/ProfileMenu";
import {
  WorkspaceSidebar,
  WorkspaceSidebarCollapseButton,
  useWorkspaceSidebar,
  type WorkspaceSidebarNavItem,
} from "@/components/workspace/WorkspaceSidebar";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/ToastProvider";
import type { GymConfig } from "@/config/schema";
import type { AuthActor } from "@/server/authz";

export type RoleWorkspaceIcon =
  | "overview"
  | "members"
  | "availability"
  | "profile"
  | "entrance"
  | "plans"
  | "schedule"
  | "progress";

export type RoleWorkspaceNavItem = {
  href: string;
  label: string;
  icon: RoleWorkspaceIcon;
};

type Props = {
  brand: GymConfig["brand"];
  actor: AuthActor;
  identityMeta: string;
  nav: readonly RoleWorkspaceNavItem[];
  navLabel: string;
  footerNote: string;
  children: ReactNode;
};

export function RoleWorkspaceShell({
  brand,
  actor,
  identityMeta,
  nav,
  navLabel,
  footerNote,
  children,
}: Props) {
  const router = useRouter();
  const { showToast } = useToast();
  const pathname = usePathname();
  const state = useWorkspaceSidebar({ accountId: actor.userId, variant: "role" });

  async function signOut() {
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error("Sign out could not be completed.");
      showToast({ title: "Signed out", variant: "success" });
      router.replace("/login");
    } catch {
      showToast({ title: "Sign out failed", description: "Check your connection and try again.", variant: "error" });
    }
  }

  function isActive(href: string) {
    if (pathname !== href && !pathname.startsWith(`${href}/`)) return false;
    return !nav.some(
      (item) =>
        item.href !== href &&
        item.href.length > href.length &&
        (pathname === item.href || pathname.startsWith(`${item.href}/`)),
    );
  }

  const navItems: WorkspaceSidebarNavItem[] = nav.map((item) => ({
    href: item.href,
    label: item.label,
    icon: <RoleNavigationIcon name={item.icon} />,
  }));

  return (
    <main
      className={`role-workspace${state.navigationOpen ? " is-navigation-open" : ""}${state.collapsed ? " is-sidebar-collapsed" : ""}`}
    >
      {state.navigationOpen ? (
        <button
          className="role-workspace__scrim"
          type="button"
          aria-label="Close navigation"
          onClick={state.closeNavigation}
        />
      ) : null}

      <WorkspaceSidebar
        variant="role"
        state={state}
        brand={brand}
        actor={actor}
        identityMeta={identityMeta}
        navLabel={navLabel}
        nav={navItems}
        footerNote={footerNote}
        isActive={isActive}
        onSignOut={signOut}
      />

      <div className="role-workspace__main">
        <header className="role-workspace__topbar">
          <WorkspaceSidebarCollapseButton variant="role" state={state} />
          <button
            ref={state.menuButtonRef}
            className="role-workspace__menu"
            type="button"
            aria-label="Open navigation"
            aria-expanded={state.navigationOpen}
            onClick={state.openNavigation}
          >
            <MenuIcon size="feature" />
          </button>
          <span className="role-workspace__mobile-brand">{brand.name}</span>
          <span className="role-workspace__role-chip">{navLabel}</span>
          <ProfileMenu
            name={actor.name}
            email={actor.email}
            image={actor.image}
            links={[{ href: "/trainer/profile", label: "View profile" }]}
            onSignOut={signOut}
          />
        </header>

        <div className="role-workspace__content">{children}</div>
      </div>
    </main>
  );
}

const ROLE_NAV_ICONS = {
  overview: LayoutGridIcon,
  members: UsersIcon,
  availability: CalendarIcon,
  profile: UserIcon,
  entrance: BuildingIcon,
  plans: ClipboardListIcon,
  schedule: CalendarCheckIcon,
  progress: ChartLineIcon,
} as const;

function RoleNavigationIcon({ name }: { name: RoleWorkspaceIcon }) {
  const Icon = ROLE_NAV_ICONS[name];
  return <Icon size="nav" />;
}
