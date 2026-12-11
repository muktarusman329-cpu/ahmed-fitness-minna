"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloseIcon, MenuIcon, MessageIcon } from "@/components/ui/Icons";
import { AuthActions } from "@/components/layout/AuthActions";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Dialog } from "@/components/ui/Dialog";
import { Magnetic } from "@/components/motion/Magnetic";
import type { GymConfig } from "@/config/schema";
import { useEffect, useState } from "react";

export function SiteHeader({ brand, navigation, whatsappHref, showJoin, signedIn }: SiteHeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    setMenuOpen(false);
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
              <MessageIcon size="control" aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          ) : null}
          {showJoin ? (
            <Magnetic>
              <ButtonLink href="/join" variant="secondary" size="compact">
                Join
              </ButtonLink>
            </Magnetic>
          ) : null}
          <AuthActions signedIn={signedIn} presentation="compact" />
          <Button
            variant="ghost"
            className="menu-toggle"
            onClick={() => setMenuOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-label="Open menu"
          >
            <MenuIcon size="feature" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <Dialog
        open={menuOpen}
        onOpenChange={setMenuOpen}
        className="mobile-menu"
        ariaLabel="Site menu"
      >
        <div className="mobile-menu__top">
          <Logo brand={brand} />
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="icon-button"
            onClick={closeMenu}
            aria-label="Close menu"
          >
            <CloseIcon size="feature" aria-hidden="true" />
          </Button>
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
          <AuthActions signedIn={signedIn} presentation="block" onNavigate={closeMenu} />
          {showJoin ? (
            <ButtonLink href="/join" variant="secondary" onClick={closeMenu}>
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
              <MessageIcon size="control" aria-hidden="true" />
              Message us on WhatsApp
            </ButtonLink>
          ) : null}
        </div>
      </Dialog>
    </header>
  );
}

type SiteHeaderProps = {
  brand: GymConfig["brand"];
  navigation: GymConfig["navigation"];
  whatsappHref: string | null;
  showJoin: boolean;
  /** Whether the session cookie on this request belongs to a signed-in account. */
  signedIn: boolean;
};