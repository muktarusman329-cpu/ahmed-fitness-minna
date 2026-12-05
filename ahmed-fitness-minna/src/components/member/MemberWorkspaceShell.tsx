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

type Props = {
  brand: GymConfig["brand"];
  actor: AuthActor;
  memberNumber: string;
  children: ReactNode;
};

const navigation = [
  { href: "/account", label: "Overview", icon: "overview" },
  { href: "/membership", label: "Membership & Payments", icon: "membership" },
  { href: "/account/training", label: "My Training", icon: "training" },
  { href: "/account/access", label: "Gym Access & Attendance", icon: "access" },
  { href: "/account/profile", label: "My Profile", icon: "profile" },
  { href: "/account/security", label: "Account Security", icon: "security" },
] as const;

export function MemberWorkspaceShell({
  brand,
  actor,
  memberNumber,
  children,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const state = useWorkspaceSidebar({ accountId: actor.userId, variant: "member" });

  async function signOut() {
    await authClient.signOut();
    router.replace("/login");
  }

  function isActive(href: string) {
    if (href === "/account") return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const navItems: WorkspaceSidebarNavItem[] = navigation.map((item) => ({
    href: item.href,
    label: item.label,
    icon: <MemberNavigationIcon name={item.icon} />,
  }));

  return (
    <main
      className={`member-workspace${state.navigationOpen ? " is-navigation-open" : ""}${state.collapsed ? " is-sidebar-collapsed" : ""}`}
    >
      {state.navigationOpen ? (
        <button
          className="member-workspace__scrim"
          type="button"
          aria-label="Close member navigation"
          onClick={state.closeNavigation}
        />
      ) : null}

      <WorkspaceSidebar
        variant="member"
        state={state}
        brand={brand}
        actor={actor}
        identityMeta={`Member #${memberNumber}`}
        navLabel="Member workspace"
        nav={navItems}
        footerNote="TRAIN. TRANSFORM. THRIVE."
        isActive={isActive}
        onSignOut={signOut}
      />

      <div className="member-workspace__main">
        <header className="member-workspace__topbar">
          <WorkspaceSidebarCollapseButton variant="member" state={state} />
          <button
            ref={state.menuButtonRef}
            className="member-workspace__menu"
            type="button"
            aria-label="Open member navigation"
            aria-expanded={state.navigationOpen}
            onClick={state.openNavigation}
          >
            <MenuIcon size={21} />
          </button>
          <span className="member-workspace__mobile-brand">AHMED FITNESS</span>
          <span className="member-workspace__topbar-member">{actor.name}</span>
        </header>

        <div className="member-workspace__content">{children}</div>
      </div>
    </main>
  );
}

function MemberNavigationIcon({
  name,
}: {
  name: (typeof navigation)[number]["icon"];
}) {
  const paths: Record<typeof name, ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    membership: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></>,
    training: <><path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" /></>,
    access: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    profile: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
    security: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2" /></>,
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
