import type { ReactNode } from "react";

export type EmptyStateProps = {
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  /** Decorative glyph; the title and body already name the state. */
  icon?: ReactNode;
  size?: "page" | "compact";
  tone?: "neutral" | "accent" | "warning";
  /** `inset` for panels that already carry their own border; `plain` for inline notes. */
  variant?: "card" | "inset" | "plain";
  /** `center` for tall empty panels, e.g. the trainer day views. */
  align?: "start" | "center";
  headingLevel?: 2 | 3 | 4;
  className?: string;
};

const HEADINGS = {
  2: "h2",
  3: "h3",
  4: "h4",
} as const;

export function EmptyState({
  title,
  body,
  action,
  icon,
  size = "page",
  tone = "neutral",
  variant = "card",
  align = "start",
  headingLevel = 2,
  className,
}: EmptyStateProps) {
  const Heading = HEADINGS[headingLevel];
  const classes = [
    "empty-state",
    size === "compact" ? "empty-state--compact" : null,
    tone === "neutral" ? null : `empty-state--${tone}`,
    variant === "inset" || variant === "plain" ? `empty-state--${variant}` : null,
    align === "center" ? "empty-state--center" : null,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes}>
      {icon ? (
        <span className="empty-state__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <Heading className="empty-state__title">{title}</Heading>
      {body ? <p className="empty-state__body">{body}</p> : null}
      {action ? <div className="empty-state__action">{action}</div> : null}
    </div>
  );
}
