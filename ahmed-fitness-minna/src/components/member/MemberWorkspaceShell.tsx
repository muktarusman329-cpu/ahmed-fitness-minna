"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import {
  CheckCircleIcon,
  CreditCardIcon,
  DumbbellIcon,
  LayoutGridIcon,
  LockIcon,
  MenuIcon,
  UserIcon,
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
  const { showToast } = useToast();
  const pathname = usePathname();
  const state = useWorkspaceSidebar({ accountId: actor.userId, variant: "member" });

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
            <MenuIcon size="feature" />
          </button>
          <span className="member-workspace__mobile-brand">{brand.name}</span>
          <ProfileMenu
            name={actor.name}
            email={actor.email}
            image={actor.image}
            links={[
              { href: "/account/profile", label: "View profile" },
              { href: "/account/security", label: "Settings" },
            ]}
            onSignOut={signOut}
          />
        </header>

        <div className="member-workspace__content">{children}</div>
      </div>
    </main>
  );
}

const MEMBER_NAV_ICONS = {
  overview: LayoutGridIcon,
  membership: CreditCardIcon,
  training: DumbbellIcon,
  access: CheckCircleIcon,
  profile: UserIcon,
  security: LockIcon,
} as const;

function MemberNavigationIcon({
  name,
}: {
  name: (typeof navigation)[number]["icon"];
}) {
  const Icon = MEMBER_NAV_ICONS[name];
  return <Icon size="nav" />;
}
