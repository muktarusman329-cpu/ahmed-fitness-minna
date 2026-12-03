"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  websiteSettingsPages,
  type WebsiteSettingsPageId,
} from "@/config/website-settings-pages";
import { SettingsGlyph } from "@/components/admin/SettingsGlyph";

export function WebsiteSettingsNav({
  active,
}: {
  active: WebsiteSettingsPageId;
}) {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const activeLink = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    activeLink?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active]);

  const groups = Array.from(
    new Set(websiteSettingsPages.map((page) => page.group)),
  );

  return (
    <nav ref={navRef} className="cms-nav" aria-label="Website settings sections">
      <div className="cms-nav__head">
        <span>Website configuration</span>
        <small>{websiteSettingsPages.length - 1} areas</small>
      </div>
      {groups.map((group) => (
        <div className="cms-nav__group" key={group}>
          <p className="cms-nav__group-label">{group}</p>
          {websiteSettingsPages
            .filter((page) => page.group === group)
            .map((page) => {
              const isActive = page.id === active;
              return (
                <Link
                  key={page.id}
                  className={`cms-nav__link${isActive ? " is-active" : ""}`}
                  href={page.href}
                  aria-current={isActive ? "page" : undefined}
                >
                  <span className="cms-nav__icon" aria-hidden="true">
                    <SettingsGlyph name={page.icon} size={18} />
                  </span>
                  <span className="cms-nav__copy">
                    <strong>{page.label}</strong>
                    <small>{page.description}</small>
                  </span>
                  <span className="cms-nav__chevron" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </span>
                </Link>
              );
            })}
        </div>
      ))}
      <p className="cms-nav__footer">
        Saves update the shared website record used by every public page.
      </p>
    </nav>
  );
}
