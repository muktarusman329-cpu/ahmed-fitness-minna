"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { MenuIcon } from "@/components/ui/Icons";
import {
  WorkspaceSidebar,
  WorkspaceSidebarCollapseButton,
  useWorkspaceSidebar,
  type WorkspaceSidebarNavItem,
} from "@/components/workspace/WorkspaceSidebar";
import { authClient } from "@/lib/auth-client";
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
  const pathname = usePathname();
  const state = useWorkspaceSidebar({ accountId: actor.userId, variant: "role" });

  async function signOut() {
    await authClient.signOut();
    router.replace("/login");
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
            <MenuIcon size={21} />
          </button>
          <span className="role-workspace__mobile-brand">AHMED FITNESS</span>
          <span className="role-workspace__role-chip">{navLabel}</span>
          <span className="role-workspace__topbar-member">{actor.name}</span>
        </header>

        <div className="role-workspace__content">{children}</div>
      </div>
    </main>
  );
}

function RoleNavigationIcon({ name }: { name: RoleWorkspaceIcon }) {
  const paths: Record<RoleWorkspaceIcon, ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    members: <><circle cx="9" cy="8" r="3.5" /><path d="M3 20a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5M18 20a5 5 0 0 0-2-4" /></>,
    availability: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M8 14h3M13 14h3M8 18h3" /></>,
    profile: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
    entrance: <><path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16" /><path d="M9 21v-6h6v6M9 9h.01M15 9h.01" /></>,
    plans: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4h6v3H9zM9 11h6M9 15h4" /></>,
    schedule: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M8 14h3M13 14h3M8 18h3" /></>,
    progress: <><path d="M4 19V5M4 19h16" /><path d="m8 15 3-4 3 2 4-6" /><path d="M18 7h-2.5M18 7v2.5" /></>,
  };
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
