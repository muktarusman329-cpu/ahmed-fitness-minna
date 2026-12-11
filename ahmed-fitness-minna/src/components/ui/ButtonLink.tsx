import Link from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "@/components/ui/button-classes";

export type { ButtonVariant };

type ButtonLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "children"> & {
  href: string;
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
  ariaLabel?: string;
  newTab?: boolean;
  /** Leading icon. Decorative unless `aria-label` names the action. */
  icon?: ReactNode;
  /** Trailing icon, e.g. an arrow on a "next" action. */
  iconRight?: ReactNode;
  /**
   * Saves the response instead of navigating to it. Set it for endpoints that return a file:
   * those are not router destinations, so the anchor must skip `next/link` and its prefetch.
   */
  download?: string;
};

export function ButtonLink({
  href,
  children,
  variant = "primary",
  size = "default",
  fullWidth = false,
  className,
  ariaLabel,
  newTab = false,
  icon,
  iconRight,
  download,
  ...anchorProps
}: ButtonLinkProps) {
  const classes = buttonClasses({ variant, size, fullWidth, className });
  const content = (
    <>
      {icon}
      {children}
      {iconRight}
    </>
  );
  const isExternal = download !== undefined || /^(https?:|mailto:|tel:)/.test(href);

  if (isExternal) {
    return (
      <a
        href={href}
        className={classes}
        aria-label={ariaLabel}
        download={download}
        target={newTab ? "_blank" : undefined}
        rel={newTab ? "noopener noreferrer" : undefined}
        {...anchorProps}
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={href} className={classes} aria-label={ariaLabel} {...anchorProps}>
      {content}
    </Link>
  );
}