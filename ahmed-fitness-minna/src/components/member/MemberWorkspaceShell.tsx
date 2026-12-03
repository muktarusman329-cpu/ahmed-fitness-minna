"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CloseIcon, DumbbellIcon, MenuIcon } from "@/components/ui/Icons";
import { Logo } from "@/components/ui/Logo";
import { authClient } from "@/lib/auth-client";
import type { GymConfig } from "@/config/schema";
import type { AuthActor } from "@/server/authz";

type Props = {
  brand: GymConfig["brand"];
  actor: AuthActor;
  memberNumber: string;
  title: string;
  description: string;
  children: ReactNode;
};

const navigation = [
  { href: "/account", label: "Overview", icon: "overview" },
  { href: "/membership", label: "Membership & Payments", icon: "membership" },
  { href: "/account/access", label: "Gym Access & Attendance", icon: "access" },
  { href: "/account/profile", label: "My Profile", icon: "profile" },
  { href: "/account/security", label: "Account Security", icon: "security" },
] as const;

export function MemberWorkspaceShell({
  brand,
  actor,
  memberNumber,
  title,
  description,
  children,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const navigationRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setNavigationOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!navigationOpen) return;
    const menuButton = menuButtonRef.current;
    navigationRef.current?.querySelector<HTMLElement>("a[href], button:not([disabled])")?.focus();

    function handleDrawerKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNavigationOpen(false);
        return;
      }
      if (event.key !== "Tab" || !navigationRef.current) return;
      const focusable = Array.from(
        navigationRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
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
  }, [navigationOpen]);

  async function signOut() {
    await authClient.signOut();
    router.replace("/login");
  }

  function isActive(href: string) {
    if (href === "/account") return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <main className={`member-workspace${navigationOpen ? " is-navigation-open" : ""}`}>
      {navigationOpen ? (
        <button
          className="member-workspace__scrim"
          type="button"
          aria-label="Close member navigation"
          onClick={() => setNavigationOpen(false)}
        />
      ) : null}

      <aside
        ref={navigationRef}
        className="member-workspace__sidebar"
        role={navigationOpen ? "dialog" : undefined}
        aria-modal={navigationOpen ? true : undefined}
        aria-label={navigationOpen ? "Member navigation menu" : undefined}
      >
        <div className="member-workspace__brand">
          <Logo brand={brand} className="member-workspace__logo" />
          <button
            className="member-workspace__close"
            type="button"
            aria-label="Close member navigation"
            onClick={() => setNavigationOpen(false)}
          >
            <CloseIcon size={20} />
          </button>
        </div>

        <div className="member-workspace__identity">
          <span className="member-workspace__avatar" aria-hidden="true">
            {actor.name.trim().charAt(0).toUpperCase()}
          </span>
          <span className="member-workspace__identity-copy">
            <strong>{actor.name}</strong>
            <small>Member #{memberNumber}</small>
          </span>
        </div>

        <nav
          className="member-workspace__nav"
          aria-label="Member workspace"
        >
          <p className="member-workspace__nav-heading">YOUR WORKSPACE</p>
          {navigation.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                className={`member-workspace__link${active ? " is-active" : ""}`}
                href={item.href}
                key={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setNavigationOpen(false)}
              >
                <MemberNavigationIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <div className="member-workspace__link is-disabled" aria-disabled="true">
            <DumbbellIcon size={19} />
            <span>My Training</span>
            <small>Coming later</small>
          </div>
        </nav>

        <div className="member-workspace__sidebar-footer">
          <p>TRAIN. TRANSFORM. THRIVE.</p>
          <button type="button" onClick={() => void signOut()}>Sign out</button>
        </div>
      </aside>

      <div className="member-workspace__main">
        <header className="member-workspace__topbar">
          <button
            ref={menuButtonRef}
            className="member-workspace__menu"
            type="button"
            aria-label="Open member navigation"
            aria-expanded={navigationOpen}
            onClick={() => setNavigationOpen(true)}
          >
            <MenuIcon size={21} />
          </button>
          <span className="member-workspace__mobile-brand">AHMED FITNESS</span>
          <span className="member-workspace__topbar-member">{actor.name}</span>
        </header>

        <div className="member-workspace__content">
          <header className="member-page-heading">
            <p className="member-kicker">MEMBER WORKSPACE</p>
            <h1>{title}</h1>
            <p>{description}</p>
          </header>
          {children}
        </div>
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
