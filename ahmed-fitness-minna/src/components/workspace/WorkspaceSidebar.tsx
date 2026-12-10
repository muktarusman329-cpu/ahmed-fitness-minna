"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { CloseIcon, LogOutIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from "@/components/ui/Icons";
import { Logo, LogoMark } from "@/components/ui/Logo";
import { UserAvatar } from "@/components/ui/UserAvatar";
import type { GymConfig } from "@/config/schema";
import type { AuthActor } from "@/server/authz";

export type WorkspaceSidebarVariant = "role" | "member";

export type WorkspaceSidebarNavItem = {
  href: string;
  label: string;
  icon: ReactNode;
};

export type WorkspaceSidebarState = {
  id: string;
  navigationOpen: boolean;
  collapsed: boolean;
  navigationRef: RefObject<HTMLElement | null>;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  openNavigation: () => void;
  closeNavigation: () => void;
  toggleCollapsed: () => void;
};

const STORAGE_PREFIX = "ahmed-workspace-sidebar";

type UseWorkspaceSidebarOptions = {
  accountId: string;
  variant: WorkspaceSidebarVariant;
};

export function useWorkspaceSidebar({
  accountId,
  variant,
}: UseWorkspaceSidebarOptions): WorkspaceSidebarState {
  const pathname = usePathname();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const navigationRef = useRef<HTMLElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const storageKey = `${STORAGE_PREFIX}:${variant}:${accountId}`;

  useEffect(() => {
    setNavigationOpen(false);
  }, [pathname]);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(storageKey) === "collapsed");
    } catch {
      setCollapsed(false);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!navigationOpen) return;
    const menuButton = menuButtonRef.current;
    navigationRef.current
      ?.querySelector<HTMLElement>("a[href], button:not([disabled])")
      ?.focus();

    function handleDrawerKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNavigationOpen(false);
        return;
      }
      if (event.key !== "Tab" || !navigationRef.current) return;
      const focusable = Array.from(
        navigationRef.current.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled])",
        ),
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

  const openNavigation = useCallback(() => setNavigationOpen(true), []);
  const closeNavigation = useCallback(() => setNavigationOpen(false), []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(storageKey, next ? "collapsed" : "expanded");
      } catch {
        // Preference persistence is best-effort; the UI still toggles.
      }
      return next;
    });
  }, [storageKey]);

  return {
    id: `${variant}-workspace-sidebar`,
    navigationOpen,
    collapsed,
    navigationRef,
    menuButtonRef,
    openNavigation,
    closeNavigation,
    toggleCollapsed,
  };
}

type Props = {
  variant: WorkspaceSidebarVariant;
  state: WorkspaceSidebarState;
  brand: GymConfig["brand"];
  actor: AuthActor;
  identityMeta: string;
  navLabel: string;
  nav: readonly WorkspaceSidebarNavItem[];
  footerNote: string;
  isActive: (href: string) => boolean;
  onSignOut: () => void | Promise<void>;
};

export function WorkspaceSidebar({
  variant,
  state,
  brand,
  actor,
  identityMeta,
  navLabel,
  nav,
  footerNote,
  isActive,
  onSignOut,
}: Props) {
  const prefix = `${variant}-workspace`;
  const { navigationOpen } = state;

  return (
    <aside
      ref={state.navigationRef}
      id={state.id}
      className={`${prefix}__sidebar`}
      aria-label={navigationOpen ? `${navLabel} navigation menu` : `${navLabel} sidebar`}
      role={navigationOpen ? "dialog" : undefined}
      aria-modal={navigationOpen ? true : undefined}
    >
      <div className={`${prefix}__brand`}>
        <Logo brand={brand} className={`${prefix}__logo`} surface="light" />
        <span className={`${prefix}__collapsed-brand`} aria-hidden="true">
          <LogoMark brand={brand} />
        </span>
        <button
          className={`${prefix}__close`}
          type="button"
          aria-label="Close navigation"
          onClick={state.closeNavigation}
        >
          <CloseIcon size="nav" />
        </button>
      </div>

      <div className={`${prefix}__identity`}>
        <UserAvatar
          className={`${prefix}__avatar`}
          name={actor.name}
          image={actor.image}
        />
        <span className={`${prefix}__identity-copy`}>
          <strong>{actor.name}</strong>
          <small>{identityMeta}</small>
        </span>
      </div>

      <nav className={`${prefix}__nav`} aria-label={navLabel}>
        <p className={`${prefix}__nav-heading`}>YOUR WORKSPACE</p>
        {nav.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              className={`${prefix}__link${active ? " is-active" : ""}`}
              href={item.href}
              key={item.href}
              aria-current={active ? "page" : undefined}
              aria-label={item.label}
              title={item.label}
              onClick={state.closeNavigation}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className={`${prefix}__sidebar-footer`}>
        <p>{footerNote}</p>
        <button
          className={`${prefix}__signout`}
          type="button"
          aria-label="Sign out"
          onClick={() => void onSignOut()}
        >
          <span>{/* label */}Sign out</span>
          <LogOutIcon size="control" />
        </button>
      </div>
    </aside>
  );
}

export function WorkspaceSidebarCollapseButton({
  variant,
  state,
}: {
  variant: WorkspaceSidebarVariant;
  state: WorkspaceSidebarState;
}) {
  const prefix = `${variant}-workspace`;
  return (
    <button
      className={`${prefix}__collapse`}
      type="button"
      aria-label={state.collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-expanded={!state.collapsed}
      aria-controls={state.id}
      onClick={state.toggleCollapsed}
    >
      {state.collapsed ? (
        <PanelLeftOpenIcon size="control" />
      ) : (
        <PanelLeftCloseIcon size="control" />
      )}
    </button>
  );
}


