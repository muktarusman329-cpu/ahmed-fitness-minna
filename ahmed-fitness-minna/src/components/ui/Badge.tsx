import type { ReactNode } from "react";

export function Badge({
  children,
  tone = "primary",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "primary" | "accent" | "success";
  className?: string;
}) {
  const classNames = [
    "badge",
    `badge--${tone}`,
    className,
  ].filter(Boolean).join(" ");

  return <span className={classNames}>{children}</span>;
}