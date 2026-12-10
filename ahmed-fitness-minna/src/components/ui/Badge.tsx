import type { ReactNode } from "react";

export type BadgeTone =
  | "neutral"
  | "primary"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info"
  // Domain aliases: the four statuses the platform actually labels.
  | "active"
  | "pending"
  | "expired"
  | "suspended";

export type BadgeProps = {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
};

export function Badge({ children, tone = "primary", className }: BadgeProps) {
  const classNames = ["badge", `badge--${tone}`, className].filter(Boolean).join(" ");

  return <span className={classNames}>{children}</span>;
}
