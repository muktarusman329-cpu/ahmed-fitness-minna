"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SkBlock, SkCircle, SkLine, SkStack } from "@/components/skeletons/primitives";

const ADMIN_PINNED_KEY = "ahmed-admin-sidebar-pinned";

function useAdminSidebarPinned() {
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    try {
      setPinned(window.sessionStorage.getItem(ADMIN_PINNED_KEY) === "true");
    } catch {
      setPinned(false);
    }
  }, []);
  return pinned;
}

function useWorkspaceSidebarCollapsed(variant: "member" | "role") {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const prefix = `ahmed-workspace-sidebar:${variant}:`;
    try {
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index);
        if (key?.startsWith(prefix) && window.localStorage.getItem(key) === "collapsed") {
          setCollapsed(true);
          return;
        }
      }
    } catch {
      setCollapsed(false);
    }
  }, [variant]);
  return collapsed;
}

function AdminSidebarSkeleton() {
  const sections = [
    { rows: 1, heading: true },
    { rows: 8, heading: true },
    { rows: 2, heading: true },
  ];

  return (
    <aside className="admin-sidebar sk-chrome-sidebar" aria-hidden="true">
      <div className="admin-sidebar__brand">
        <SkBlock className="sk-brand-wide" style={{ height: 34 }} />
        <SkBlock className="sk-brand-mark" />
      </div>
      <div className="admin-sidebar__nav sk-nav">
        {sections.map((section, sectionIndex) => (
          <div className="sk-nav-section" key={sectionIndex}>
            <SkLine className="sk-line--sm sk-nav-section__label" style={{ width: 86 }} />
            {Array.from({ length: section.rows }, (_, rowIndex) => (
              <div className="sk-nav-row" key={rowIndex}>
                <SkCircle size={19} />
                <SkLine className="sk-nav-label" style={{ width: `${64 + ((rowIndex + sectionIndex) % 3) * 12}%` }} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="admin-sidebar__footer sk-nav">
        <div className="sk-nav-row">
          <SkCircle size={19} />
          <SkLine className="sk-nav-label" style={{ width: "58%" }} />
        </div>
        <div className="sk-nav-row">
          <SkCircle size={19} />
          <SkLine className="sk-nav-label" style={{ width: "66%" }} />
        </div>
        <SkLine className="sk-line--sm sk-nav-label" style={{ width: "48%", margin: "10px 10px 0" }} />
      </div>
    </aside>
  );
}

export function AdminLoadingShell({ children }: { children: ReactNode }) {
  const pinned = useAdminSidebarPinned();
  return (
    <main
      className={`admin-app${pinned ? " is-pinned" : " is-collapsed"}`}
      data-shell="admin"
      aria-busy="true"
    >
      <AdminSidebarSkeleton />
      <div className="admin-main">
        <header className="admin-topbar" aria-hidden="true">
          <div className="admin-topbar__lead">
            <SkBlock className="sk-topbar-button" />
            <SkBlock className="sk-topbar-button" />
            <div className="admin-topbar__context">
              <SkLine className="sk-line--sm" style={{ width: 96 }} />
              <SkLine className="sk-line--sm" style={{ width: 146 }} />
            </div>
          </div>
          <SkBlock className="sk-search" />
          <div className="admin-topbar__actions">
            <SkCircle size={36} />
            <SkStack gap={5}>
              <SkLine className="sk-line--sm" style={{ width: 92 }} />
              <SkLine className="sk-line--sm" style={{ width: 48 }} />
            </SkStack>
          </div>
        </header>
        <section className="admin-content">{children}</section>
      </div>
    </main>
  );
}

function WorkspaceSidebarSkeleton({ variant, rows }: { variant: "member" | "role"; rows: number }) {
  const prefix = `${variant}-workspace`;
  return (
    <aside className={`${prefix}__sidebar sk-chrome-sidebar`} aria-hidden="true">
      <div className={`${prefix}__brand`}>
        <SkBlock className="sk-brand-wide" style={{ height: 32 }} />
      </div>
      <div className={`${prefix}__identity`}>
        <SkCircle size={44} />
        <SkStack gap={6} className={`${prefix}__identity-copy`}>
          <SkLine style={{ width: 118 }} />
          <SkLine className="sk-line--sm" style={{ width: 76 }} />
        </SkStack>
      </div>
      <nav className={`${prefix}__nav`} aria-hidden="true">
        <SkLine className="sk-line--sm" style={{ width: 96, margin: "0 10px 7px" }} />
        {Array.from({ length: rows }, (_, index) => (
          <div className="sk-side-row" key={index}>
            <SkCircle size={18} />
            <SkLine className="sk-side-label" style={{ width: `${58 + (index % 3) * 14}%` }} />
          </div>
        ))}
      </nav>
      <div className={`${prefix}__sidebar-footer`}>
        <SkLine className="sk-line--sm" style={{ width: 128 }} />
        <SkLine className="sk-line--sm" style={{ width: 58 }} />
      </div>
    </aside>
  );
}

function WorkspaceTopbarSkeleton({ variant }: { variant: "member" | "role" }) {
  const prefix = `${variant}-workspace`;
  return (
    <header className={`${prefix}__topbar`} aria-hidden="true">
      <SkCircle size={34} />
      <SkBlock className="sk-topbar-button" />
      <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 12 }}>
        <SkLine className="sk-line--sm" style={{ width: 88 }} />
        <SkLine className="sk-line--sm" style={{ width: 110 }} />
      </span>
    </header>
  );
}

function WorkspaceHeadingSkeleton({ variant }: { variant: "member" | "role" }) {
  const prefix = variant === "member" ? "member-page-heading" : "role-page-heading";
  const kicker = variant === "member" ? "member-kicker" : "role-kicker";
  return (
    <header className={prefix}>
      <SkLine className={["sk-line--sm", kicker].join(" ")} style={{ width: 132 }} />
      <SkLine className="sk-line--xl" style={{ width: "min(430px, 82%)" }} />
      <SkLine style={{ width: "min(560px, 94%)" }} />
    </header>
  );
}

export function MemberLoadingShell({ children }: { children: ReactNode }) {
  const collapsed = useWorkspaceSidebarCollapsed("member");
  return (
    <main
      className={`member-workspace${collapsed ? " is-sidebar-collapsed" : ""}`}
      data-shell="member"
      aria-busy="true"
    >
      <WorkspaceSidebarSkeleton variant="member" rows={6} />
      <div className="member-workspace__main">
        <WorkspaceTopbarSkeleton variant="member" />
        <div className="member-workspace__content">
          <WorkspaceHeadingSkeleton variant="member" />
          {children}
        </div>
      </div>
    </main>
  );
}

export function RoleLoadingShell({ children }: { children: ReactNode }) {
  const collapsed = useWorkspaceSidebarCollapsed("role");
  return (
    <main
      className={`role-workspace${collapsed ? " is-sidebar-collapsed" : ""}`}
      data-shell="role"
      aria-busy="true"
    >
      <WorkspaceSidebarSkeleton variant="role" rows={6} />
      <div className="role-workspace__main">
        <WorkspaceTopbarSkeleton variant="role" />
        <div className="role-workspace__content">
          <WorkspaceHeadingSkeleton variant="role" />
          {children}
        </div>
      </div>
    </main>
  );
}

function ReceptionTopbarSkeleton() {
  return (
    <header className="reception-shell__topbar" aria-hidden="true">
      <div className="reception-shell__brand">
        <SkBlock className="sk-brand-wide" style={{ height: 32 }} />
        <SkLine className="sk-line--sm" style={{ width: 92 }} />
      </div>
      <div className="reception-shell__actions">
        <SkLine className="sk-line--sm" style={{ width: 148 }} />
        <SkLine className="sk-line--sm" style={{ width: 64 }} />
        <SkCircle size={34} />
        <SkStack gap={5}>
          <SkLine className="sk-line--sm" style={{ width: 96 }} />
          <SkLine className="sk-line--sm" style={{ width: 54 }} />
        </SkStack>
      </div>
    </header>
  );
}

export function ReceptionLoadingShell({ children }: { children: ReactNode }) {
  return (
    <main className="reception-shell" data-shell="reception" aria-busy="true">
      <ReceptionTopbarSkeleton />
      <div className="reception-shell__content">
        <header className="role-page-heading reception-shell__heading">
          <SkLine className="sk-line--sm" style={{ width: 146 }} />
          <SkLine className="sk-line--xl" style={{ width: "min(390px, 80%)" }} />
          <SkLine style={{ width: "min(540px, 94%)" }} />
        </header>
        {children}
      </div>
    </main>
  );
}
