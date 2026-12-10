import type { ReactNode } from "react";
import { StatusIcon, type StatusTone } from "@/components/ui/Icons";

export type FeedbackTone = StatusTone;

export type FeedbackProps = {
  tone?: FeedbackTone;
  children: ReactNode;
  /** Set false where the surrounding text already carries the meaning, e.g. a dense toolbar. */
  icon?: boolean;
  className?: string;
  id?: string;
};

/**
 * Inline form/panel feedback. Errors use `role="alert"`; everything else is a polite
 * status, so failed operations are never announced as routine updates.
 */
export function Feedback({ tone = "info", children, icon = true, className, id }: FeedbackProps) {
  const classes = ["feedback", `feedback--${tone}`, className].filter(Boolean).join(" ");

  return (
    <p id={id} className={classes} role={tone === "error" ? "alert" : "status"}>
      {icon ? (
        <span className="feedback__icon">
          <StatusIcon tone={tone} size="caption" />
        </span>
      ) : null}
      <span className="feedback__text">{children}</span>
    </p>
  );
}
