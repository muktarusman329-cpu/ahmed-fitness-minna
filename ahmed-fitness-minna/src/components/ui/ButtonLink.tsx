import Link from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "@/components/ui/button-classes";

export type { ButtonVariant };

type ButtonLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "children"> & {
  href: string;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
  ariaLabel?: string;
  newTab?: boolean;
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
  ...anchorProps
}: ButtonLinkProps) {
  const classes = buttonClasses({ variant, size, fullWidth, className });
  const isExternal = /^(https?:|mailto:|tel:)/.test(href);

  if (isExternal) {
    return (
      <a
        href={href}
        className={classes}
        aria-label={ariaLabel}
        target={newTab ? "_blank" : undefined}
        rel={newTab ? "noopener noreferrer" : undefined}
        {...anchorProps}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={classes} aria-label={ariaLabel} {...anchorProps}>
      {children}
    </Link>
  );
}
