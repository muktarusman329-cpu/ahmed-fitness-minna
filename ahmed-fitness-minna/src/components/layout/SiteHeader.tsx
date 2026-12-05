"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloseIcon, MenuIcon, MessageIcon } from "@/components/ui/Icons";
import { Logo } from "@/components/ui/Logo";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Magnetic } from "@/components/motion/Magnetic";
import type { GymConfig } from "@/config/schema";
import { useEffect, useRef, useState } from "react";

export function SiteHeader({ brand, navigation, whatsappHref, showJoin }: SiteHeaderProps) {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousOverflow = useRef("");
  const [scrolled, setScrolled] = useState(false);

  const openMenu = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    previousOverflow.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
  };

  const closeMenu = () => dialogRef.current?.close();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      document.body.style.overflow = previousOverflow.current;
    };
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  useEffect(() => {
    dialogRef.current?.close();
  }, [pathname]);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setScrolled(window.scrollY > 12);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const isActive = (href: string) =>
    pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));

  const isHome = pathname === "/";

  return (
    <header
      className={[
        "site-header",
        isHome ? "site-header--home" : "",
        scrolled ? "is-scrolled" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="container site-header__inner">
        <Logo brand={brand} priority />

        <nav className="site-nav" aria-label="Primary">
          <ul>
            {navigation.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className="site-nav__link"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="site-header__actions">
          {whatsappHref ? (
            <a
              className="header-whatsapp"
              href={whatsappHref}
              aria-label="WhatsApp — chat with us"
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageIcon size={18} aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          ) : null}
          {showJoin ? (
            <Magnetic>
              <ButtonLink href="/join" className="btn--compact">
                Join
              </ButtonLink>
            </Magnetic>
          ) : null}
          <button
            type="button"
            className="menu-toggle"
            onClick={openMenu}
            aria-haspopup="dialog"
            aria-label="Open menu"
          >
            <MenuIcon size={22} aria-hidden="true" />
          </button>
        </div>
      </div>

      <dialog
        ref={dialogRef}
        className="mobile-menu"
        aria-label="Site menu"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu();
        }}
      >
        <div className="mobile-menu__top">
          <Logo brand={brand} />
          <button
            type="button"
            className="icon-button"
            onClick={closeMenu}
            aria-label="Close menu"
          >
            <CloseIcon size={22} aria-hidden="true" />
          </button>
        </div>
        <nav className="mobile-menu__nav" aria-label="Mobile">
          <ul>
            {navigation.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={closeMenu}
                  aria-current={isActive(item.href) ? "page" : undefined}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mobile-menu__actions">
          {showJoin ? (
            <ButtonLink href="/join" className="btn" onClick={closeMenu}>
              Join
            </ButtonLink>
          ) : null}
          {whatsappHref ? (
            <ButtonLink
              variant="secondary"
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={closeMenu}
            >
              <MessageIcon size={18} aria-hidden="true" />
              Message us on WhatsApp
            </ButtonLink>
          ) : null}
        </div>
      </dialog>
    </header>
  );
}

type SiteHeaderProps = {
  brand: GymConfig["brand"];
  navigation: GymConfig["navigation"];
  whatsappHref: string | null;
  showJoin: boolean;
};