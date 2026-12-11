"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/ToastProvider";
import { hasPermission } from "@/lib/authorization";
import { Button } from "@/components/ui/Button";
import { Logo, LogoMark } from "@/components/ui/Logo";
import {
  BuildingIcon,
  CalendarCheckIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  CreditCardIcon,
  DumbbellIcon,
  LayoutPanelLeftIcon,
  PanelLeftCloseIcon,
  SettingsIcon,
  UserIcon,
  UsersIcon,
} from "@/components/ui/Icons";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { GlobalSearch, type SearchDestination } from "@/components/admin/GlobalSearch";
import {
  BellIcon,
  CloseIcon,
  MailIcon,
  MenuIcon,
  ShieldCheckIcon,
} from "@/components/ui/Icons";
import type { GymConfig } from "@/config/schema";
import type { AuthActor } from "@/server/authz";

type DashboardShellProps = {
  brand: GymConfig["brand"];
  actor: AuthActor;
  children: ReactNode;
  dateLabel?: string;
};

type NavigationItem = {
  href: string;
  label: string;
  icon: ReactNode;
};

const PINNED_SIDEBAR_STORAGE_KEY = "ahmed-admin-sidebar-pinned";
const HOVER_SUPPRESSION_STORAGE_KEY = "ahmed-admin-sidebar-hover-suppressed";

function NavigationLink({
  item,
  active,
  onNavigate,
}: {
  item: NavigationItem;
  active: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      className={`admin-sidebar__link${active ? " is-active" : ""}`}
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={item.label}
      title={item.label}
      onClick={onNavigate}
    >
      <span className="admin-sidebar__icon" aria-hidden="true">{item.icon}</span>
      <span className="admin-sidebar__label">{item.label}</span>
    </Link>
  );
}

export function DashboardShell({
  brand,
  actor,
  children,
  dateLabel,
}: DashboardShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [hoverSuppressed, setHoverSuppressed] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarExpanded = sidebarPinned || (sidebarHovered && !hoverSuppressed);
  const sidebarCollapsed = !sidebarExpanded;
  const isAdministrator = actor.role === "Owner" || actor.role === "Administrator";
  const canManageSettings =
    actor.role === "Owner" || hasPermission(actor, "settings:read");
  const canOpenEntrance =
    actor.role === "Owner" ||
    actor.role === "Reception" ||
    (actor.role === "Administrator" && hasPermission(actor, "attendance:verify"));
  const canReviewAttendance = isAdministrator && hasPermission(actor, "attendance:verify");
  const canReadMembers = isAdministrator && hasPermission(actor, "members:read");
  const canReadTrainers = isAdministrator && hasPermission(actor, "trainers:read");
  const canReadStaff = isAdministrator && hasPermission(actor, "staff:read");
  const canReadMembershipPlans =
    isAdministrator && hasPermission(actor, "membership-plans:read");
  const canReadSubscriptions = isAdministrator && hasPermission(actor, "subscriptions:read");
  const canReadPayments = isAdministrator && hasPermission(actor, "payments:read");
  const canReadLeads = isAdministrator && hasPermission(actor, "leads:read");

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isAdministrator) return;
    setSidebarPinned(
      window.sessionStorage.getItem(PINNED_SIDEBAR_STORAGE_KEY) === "true",
    );
    setHoverSuppressed(
      window.sessionStorage.getItem(HOVER_SUPPRESSION_STORAGE_KEY) === "true",
    );
  }, [isAdministrator]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const menuButton = menuButtonRef.current;
    sidebarRef.current?.querySelector<HTMLElement>('a[href], button:not([disabled])')?.focus();

    function handleDrawerKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSidebarOpen(false);
        return;
      }
      if (event.key !== "Tab" || !sidebarRef.current) return;
      const focusable = Array.from(
        sidebarRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDrawerKeyDown);
    return () => {
      document.removeEventListener("keydown", handleDrawerKeyDown);
      menuButton?.focus();
    };
  }, [sidebarOpen]);

  const { showToast } = useToast();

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

  function closeSidebarAfterSelection() {
    setSidebarOpen(false);
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (sidebarPinned) return;
    setSidebarHovered(false);
    setHoverSuppressed(true);
    window.sessionStorage.setItem(HOVER_SUPPRESSION_STORAGE_KEY, "true");
  }

  function handleSidebarPointerEnter(pointerType: string) {
    if (pointerType !== "mouse" || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      return;
    }
    if (hoverSuppressed) {
      setHoverSuppressed(false);
      window.sessionStorage.removeItem(HOVER_SUPPRESSION_STORAGE_KEY);
      return;
    }
    setSidebarHovered(true);
  }

  function handleSidebarPointerLeave(pointerType: string) {
    if (pointerType !== "mouse") return;
    setSidebarHovered(false);
    setHoverSuppressed(false);
    window.sessionStorage.removeItem(HOVER_SUPPRESSION_STORAGE_KEY);
  }

  function toggleSidebarPinned() {
    if (sidebarPinned) {
      setSidebarPinned(false);
      window.sessionStorage.removeItem(PINNED_SIDEBAR_STORAGE_KEY);
      if (sidebarHovered) {
        setSidebarHovered(false);
        setHoverSuppressed(true);
        window.sessionStorage.setItem(HOVER_SUPPRESSION_STORAGE_KEY, "true");
      }
      return;
    }

    setSidebarPinned(true);
    setHoverSuppressed(false);
    window.sessionStorage.setItem(PINNED_SIDEBAR_STORAGE_KEY, "true");
    window.sessionStorage.removeItem(HOVER_SUPPRESSION_STORAGE_KEY);
  }

  const overviewItems: NavigationItem[] = [
    { href: "/admin", label: "Dashboard", icon: <ShieldCheckIcon size="nav" /> },
  ];
  const gymItems: NavigationItem[] = [
    ...(canReadMembers ? [{ href: "/admin/members", label: "Members", icon: <UsersIcon size="nav" /> }] : []),
    ...(canReadLeads ? [{ href: "/admin/leads", label: "Enquiries", icon: <MailIcon size="nav" /> }] : []),
    ...(canReadMembershipPlans ? [{ href: "/admin/membership-plans", label: "Membership plans", icon: <DumbbellIcon size="nav" /> }] : []),
    ...(canReadSubscriptions ? [{ href: "/admin/subscriptions", label: "Subscriptions", icon: <DashboardGlyph name="subscriptions" /> }] : []),
    ...(canReadPayments ? [{ href: "/admin/payments", label: "Payments", icon: <DashboardGlyph name="payments" /> }] : []),
    ...(canReviewAttendance ? [{ href: "/admin/attendance", label: "Attendance", icon: <DashboardGlyph name="attendance" /> }] : []),
    ...(canReadStaff ? [{ href: "/admin/staff", label: "Staff", icon: <DashboardGlyph name="staff" /> }] : []),
    ...(canReadTrainers ? [{ href: "/admin/trainers", label: "Trainers", icon: <DashboardGlyph name="trainers" /> }] : []),
  ];
  const configurationItems: NavigationItem[] = [
    ...(canManageSettings ? [{ href: "/admin/settings", label: "Business & website", icon: <DashboardGlyph name="settings" /> }] : []),
    { href: "/admin/security", label: "Security", icon: <ShieldCheckIcon size="nav" /> },
  ];

  const sections = [
    { label: "Overview", items: overviewItems },
    { label: "Gym management", items: gymItems },
    { label: "Configuration", items: configurationItems },
  ].filter((section) => section.items.length > 0);
  const searchDestinations: SearchDestination[] = sections.flatMap((section) =>
    section.items.map((item) => ({
      href: item.href,
      label: item.label,
      group: section.label,
    })),
  );
  const canSearchMembers = hasPermission(actor, "members:read");
  const canReadAudit = hasPermission(actor, "audit:read");

  function isActive(href: string) {
    return href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <main className={`admin-app${sidebarCollapsed ? " is-collapsed" : ""}${sidebarPinned ? " is-pinned" : ""}${sidebarOpen ? " is-drawer-open" : ""}`}>
      {sidebarOpen ? (
        <button
          className="admin-sidebar__scrim"
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}
      <aside
        ref={sidebarRef}
        className="admin-sidebar"
        aria-label="Admin navigation"
        role={sidebarOpen ? "dialog" : undefined}
        aria-modal={sidebarOpen ? true : undefined}
        onPointerEnter={(event) => handleSidebarPointerEnter(event.pointerType)}
        onPointerLeave={(event) => handleSidebarPointerLeave(event.pointerType)}
      >
        <div className="admin-sidebar__brand">
          <Logo brand={brand} className="dashboard-logo" />
          <span className="admin-sidebar__collapsed-brand" aria-hidden="true"><LogoMark brand={brand} /></span>
          <button
            className="admin-sidebar__mobile-close"
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
          >
            <CloseIcon size="nav" />
          </button>
        </div>

        <nav className="admin-sidebar__nav">
          {sections.map((section) => (
            <div className="admin-sidebar__section" key={section.label}>
              <p className="admin-sidebar__section-title">{section.label}</p>
              {section.items.map((item) => (
                <NavigationLink
                  key={item.href}
                  item={item}
                  active={isActive(item.href)}
                  onNavigate={closeSidebarAfterSelection}
                />
              ))}
            </div>
          ))}
        </nav>

        {canOpenEntrance ? (
          <Link
            className="admin-sidebar__entrance"
            href="/reception"
            aria-label="Reception workspace"
            title="Reception workspace"
            onClick={closeSidebarAfterSelection}
          >
            <DashboardGlyph name="entrance" />
            <span className="admin-sidebar__label">Reception workspace</span>
          </Link>
        ) : null}

        <div className="admin-sidebar__footer">
          <Link
            className="admin-sidebar__workspace"
            href="/admin/profile"
            aria-label="My profile"
            title="My profile"
            onClick={closeSidebarAfterSelection}
          >
            <DashboardGlyph name="profile" />
            <span className="admin-sidebar__label">My profile</span>
          </Link>
          <Link
            className="admin-sidebar__workspace"
            href="/dashboard"
            aria-label="My workspace"
            title="My workspace"
            onClick={closeSidebarAfterSelection}
          >
            <DashboardGlyph name="workspace" />
            <span className="admin-sidebar__label">My workspace</span>
          </Link>
          <p className="admin-sidebar__role">{actor.role} access</p>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar__lead">
            <button
              ref={menuButtonRef}
              className="admin-topbar__menu"
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
            >
              <MenuIcon size="feature" />
            </button>
            <button
              className="admin-topbar__collapse"
              type="button"
              aria-label={sidebarPinned ? "Collapse sidebar" : "Pin sidebar expanded"}
              aria-pressed={sidebarPinned}
              aria-expanded={sidebarExpanded}
              onClick={toggleSidebarPinned}
            >
              <DashboardGlyph name="collapse" />
            </button>
            <div className="admin-topbar__context">
              <span>{brand.name}</span>
              {dateLabel ? <time>{dateLabel}</time> : null}
            </div>
          </div>
          <GlobalSearch destinations={searchDestinations} canSearchMembers={canSearchMembers} />
          <div className="admin-topbar__actions">
            {canReadAudit ? (
              <Link
                className="admin-topbar__icon-button"
                href="/admin#recent-activity"
                aria-label="Recent administrative activity"
                title="Recent administrative activity"
              >
                <BellIcon size="nav" aria-hidden="true" />
              </Link>
            ) : null}
            <details className="admin-profile">
            <summary>
              <UserAvatar
                className="admin-profile__avatar"
                name={actor.name}
                image={actor.image}
              />
              <span className="admin-profile__identity">
                <strong>{actor.name}</strong>
                <small>{actor.role}</small>
              </span>
              <DashboardGlyph name="chevron" />
              <span className="sr-only">{`${actor.name}, ${actor.role}. Open profile menu`}</span>
            </summary>
            <div className="admin-profile__menu">
              <span>{actor.email}</span>
              <Link href="/admin/profile">My profile</Link>
              <Link href="/admin/security">Security settings</Link>
              <Button variant="ghost" onClick={signOut}>
                Sign out
              </Button>
            </div>
            </details>
          </div>
        </header>

        <section className="admin-content">{children}</section>
      </div>
    </main>
  );
}

const FULL_BLEED_ADMIN_ROUTE = "/admin/security";

type AdminWorkspaceShellProps = DashboardShellProps & {
  /**
   * Decided on the server, where the enforcement flag is readable. The client cannot
   * re-derive it: a non-`NEXT_PUBLIC_` variable is not inlined into the browser bundle,
   * so a client-side read would silently answer the opposite question.
   */
  securityEnrollmentRequired: boolean;
};

export function AdminWorkspaceShell({
  brand,
  actor,
  dateLabel,
  children,
  securityEnrollmentRequired,
}: AdminWorkspaceShellProps) {
  const pathname = usePathname();
  // Only the enrolment gate is full-bleed. The settings page that now serves the same
  // route to an account whose second factor is satisfied belongs inside the shell.
  if (pathname === FULL_BLEED_ADMIN_ROUTE && securityEnrollmentRequired) return <>{children}</>;
  return (
    <DashboardShell brand={brand} actor={actor} dateLabel={dateLabel}>
      {children}
    </DashboardShell>
  );
}

/**
 * Admin rail glyphs, all from the shared icon set. The wrapper keeps the
 * `name` API the nav items already use; the geometry lives in `ui/Icons`.
 */
const DASHBOARD_ICONS = {
  subscriptions: CalendarCheckIcon,
  payments: CreditCardIcon,
  attendance: CheckCircleIcon,
  staff: UsersIcon,
  trainers: DumbbellIcon,
  settings: SettingsIcon,
  entrance: BuildingIcon,
  workspace: LayoutPanelLeftIcon,
  profile: UserIcon,
  collapse: PanelLeftCloseIcon,
  chevron: ChevronDownIcon,
} as const;

function DashboardGlyph({ name }: { name: keyof typeof DASHBOARD_ICONS }) {
  const Icon = DASHBOARD_ICONS[name];
  return <Icon size="nav" />;
}
