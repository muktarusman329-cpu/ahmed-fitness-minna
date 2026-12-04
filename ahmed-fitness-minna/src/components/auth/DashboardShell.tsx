"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { hasPermission } from "@/lib/authorization";
import { Logo } from "@/components/ui/Logo";
import { GlobalSearch, type SearchDestination } from "@/components/admin/GlobalSearch";
import {
  BellIcon,
  CloseIcon,
  DumbbellIcon,
  MailIcon,
  MenuIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "@/components/ui/Icons";
import type { GymConfig } from "@/config/schema";
import type { AuthActor } from "@/server/authz";

type DashboardShellProps = {
  brand: GymConfig["brand"];
  actor: AuthActor;
  title: string;
  description: string;
  children: ReactNode;
  dateLabel?: string;
  hidePageHeading?: boolean;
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
  title,
  description,
  children,
  dateLabel,
  hidePageHeading = false,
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

  async function signOut() {
    await authClient.signOut();
    router.replace("/login");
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

  if (!isAdministrator) {
    return (
      <main className="dashboard-page">
        <header className="dashboard-header">
          <Logo brand={brand} className="dashboard-logo" />
          <nav className="dashboard-nav" aria-label="Account navigation">
            <Link href="/dashboard">Workspace</Link>
            {actor.role === "Member" ? <Link href="/account">Account</Link> : null}
            {actor.role === "Member" ? <Link href="/membership">Membership</Link> : null}
            {canOpenEntrance ? <Link href="/reception">Entrance</Link> : null}
            <button className="dashboard-signout" type="button" onClick={signOut}>Sign out</button>
          </nav>
        </header>
        <section className="dashboard-content">
          <p className="auth-eyebrow">{actor.role} workspace</p>
          <h1 className="dashboard-title">{title}</h1>
          <p className="dashboard-description">{description}</p>
          <div className="dashboard-user">
            <span>{actor.name}</span>
            <span>{actor.email}</span>
          </div>
          {children}
        </section>
      </main>
    );
  }

  const overviewItems: NavigationItem[] = [
    { href: "/admin", label: "Dashboard", icon: <ShieldCheckIcon size={19} /> },
  ];
  const gymItems: NavigationItem[] = [
    ...(canReadMembers ? [{ href: "/admin/members", label: "Members", icon: <UsersIcon size={19} /> }] : []),
    ...(canReadLeads ? [{ href: "/admin/leads", label: "Enquiries", icon: <MailIcon size={19} /> }] : []),
    ...(canReadMembershipPlans ? [{ href: "/admin/membership-plans", label: "Membership plans", icon: <DumbbellIcon size={19} /> }] : []),
    ...(canReadSubscriptions ? [{ href: "/admin/subscriptions", label: "Subscriptions", icon: <DashboardGlyph name="subscriptions" /> }] : []),
    ...(canReadPayments ? [{ href: "/admin/payments", label: "Payments", icon: <DashboardGlyph name="payments" /> }] : []),
    ...(canReviewAttendance ? [{ href: "/admin/attendance", label: "Attendance", icon: <DashboardGlyph name="attendance" /> }] : []),
    ...(canReadStaff ? [{ href: "/admin/staff", label: "Staff", icon: <DashboardGlyph name="staff" /> }] : []),
    ...(canReadTrainers ? [{ href: "/admin/trainers", label: "Trainers", icon: <DashboardGlyph name="trainers" /> }] : []),
  ];
  const configurationItems: NavigationItem[] = [
    ...(canManageSettings ? [{ href: "/admin/settings", label: "Business & website", icon: <DashboardGlyph name="settings" /> }] : []),
    { href: "/admin/security", label: "Security", icon: <ShieldCheckIcon size={19} /> },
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
          <span className="admin-sidebar__collapsed-brand" aria-hidden="true">AF</span>
          <button
            className="admin-sidebar__mobile-close"
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
          >
            <CloseIcon size={20} />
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
              <MenuIcon size={21} />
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
              <span>AHMED FITNESS</span>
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
                <BellIcon size={19} aria-hidden="true" />
              </Link>
            ) : null}
            <details className="admin-profile">
            <summary aria-label={`Open ${actor.name}'s profile menu`}>
              <span className="admin-profile__avatar" aria-hidden="true">
                {actor.name.trim().charAt(0).toUpperCase()}
              </span>
              <span className="admin-profile__identity">
                <strong>{actor.name}</strong>
                <small>{actor.role}</small>
              </span>
              <DashboardGlyph name="chevron" />
            </summary>
            <div className="admin-profile__menu">
              <span>{actor.email}</span>
              <Link href="/admin/security">Security settings</Link>
              <button type="button" onClick={signOut}>Sign out</button>
            </div>
            </details>
          </div>
        </header>

        <section className="admin-content">
          {hidePageHeading ? null : (
            <div className="admin-page-heading">
              <p className="auth-eyebrow">{actor.role} workspace</p>
              <h1 className="dashboard-title">{title}</h1>
              <p className="dashboard-description">{description}</p>
            </div>
          )}
          {children}
        </section>
      </div>
    </main>
  );
}

function DashboardGlyph({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    subscriptions: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
    payments: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></>,
    attendance: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    staff: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    trainers: <><path d="M6.5 6.5 17.5 17.5M21 21l-1-1M3 3l1 1M18 22l4-4M2 6l4-4M3 10l7-7M14 21l7-7" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" /></>,
    entrance: <><path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16" /><path d="M9 21v-6h6v6M9 9h.01M15 9h.01" /></>,
    workspace: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 4v16M3 9h5M3 14h5" /></>,
    collapse: <><path d="M4 5h16M4 19h16M8 5v14M14 9l-3 3 3 3" /></>,
    chevron: <path d="m7 10 5 5 5-5" />,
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
