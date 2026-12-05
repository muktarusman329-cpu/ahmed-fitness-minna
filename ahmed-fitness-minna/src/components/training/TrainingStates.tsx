import type { ReactNode } from "react";

export type TrainingIconName =
  | "plan"
  | "calendar"
  | "progress"
  | "members"
  | "spark"
  | "clock"
  | "location"
  | "note";

export function TrainingIcon({
  name,
  size = 20,
}: {
  name: TrainingIconName;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "plan" ? (
        <>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path d="M9 4h6v3H9zM9 11h6M9 15h4" />
        </>
      ) : name === "calendar" ? (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18M8 14h3M13 14h3M8 18h3" />
        </>
      ) : name === "progress" ? (
        <>
          <path d="M4 19V5M4 19h16" />
          <path d="m8 15 3-4 3 2 4-6" />
          <path d="M18 7h-2.5M18 7v2.5" />
        </>
      ) : name === "members" ? (
        <>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3 20a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5M18 20a5 5 0 0 0-2-4" />
        </>
      ) : name === "spark" ? (
        <path d="m12 3 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 8.3l5-.7Z" />
      ) : name === "clock" ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </>
      ) : name === "location" ? (
        <>
          <path d="M12 21s7-5.3 7-11a7 7 0 1 0-14 0c0 5.7 7 11 7 11Z" />
          <circle cx="12" cy="10" r="2.5" />
        </>
      ) : (
        <>
          <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" />
        </>
      )}
    </svg>
  );
}

export type TrainingStatusTone = "active" | "success" | "muted";

export function TrainingStatusPill({
  label,
  tone,
}: {
  label: string;
  tone: TrainingStatusTone;
}) {
  return <span className={`training-status training-status--${tone}`}>{label}</span>;
}

export function TrainingSectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="training-section__head">
      <div>
        <p className="training-kicker">{eyebrow}</p>
        <h2>{title}</h2>
        {description ? <p className="training-section__description">{description}</p> : null}
      </div>
      {action ? <div className="training-section__action">{action}</div> : null}
    </div>
  );
}

export function TrainingLoading({
  label = "Loading training data",
  count = 3,
}: {
  label?: string;
  count?: number;
}) {
  return (
    <div className="training-loading" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }, (_, index) => (
        <span className="training-skeleton" key={index} aria-hidden="true" />
      ))}
    </div>
  );
}

export function TrainingErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="training-state training-state--error" role="alert">
      <span className="training-state__icon" aria-hidden="true">
        <TrainingIcon name="spark" size={22} />
      </span>
      <div>
        <h3>We could not load this section</h3>
        <p>{message}</p>
      </div>
      <button type="button" className="training-btn training-btn--secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

export function TrainingEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: TrainingIconName;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="training-state training-state--empty">
      <span className="training-state__icon" aria-hidden="true">
        <TrainingIcon name={icon} size={22} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
