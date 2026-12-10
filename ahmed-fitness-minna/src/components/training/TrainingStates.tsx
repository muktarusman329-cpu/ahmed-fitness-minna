import type { ReactNode } from "react";
import {
  CalendarCheckIcon,
  ChartLineIcon,
  ClipboardListIcon,
  ClockIcon,
  DocumentIcon,
  MapPinIcon,
  StarIcon,
  UsersIcon,
  type IconStep,
} from "@/components/ui/Icons";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

export type TrainingIconName =
  | "plan"
  | "calendar"
  | "progress"
  | "members"
  | "spark"
  | "clock"
  | "location"
  | "note";

/**
 * Training-surface glyphs. `name` and `size` are the public API every training
 * panel already calls; the drawings live in ui/Icons so the plan, schedule and
 * progress panels cannot drift into three different clocks again.
 */
const TRAINING_ICONS = {
  plan: ClipboardListIcon,
  calendar: CalendarCheckIcon,
  progress: ChartLineIcon,
  members: UsersIcon,
  spark: StarIcon,
  clock: ClockIcon,
  location: MapPinIcon,
  note: DocumentIcon,
} as const;

export function TrainingIcon({
  name,
  size = "nav",
}: {
  name: TrainingIconName;
  size?: number | IconStep;
}) {
  const Icon = TRAINING_ICONS[name];
  return <Icon size={size} />;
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
        <TrainingIcon name="spark" size="feature" />
      </span>
      <div>
        <h3>We could not load this section</h3>
        <p>{message}</p>
      </div>
      <Button variant="secondary" className="training-btn training-btn--secondary" onClick={onRetry}>
        Try again
      </Button>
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
    <EmptyState
      size="compact"
      headingLevel={3}
      icon={<TrainingIcon name={icon} size="feature" />}
      title={title}
      body={description}
      action={action}
    />
  );
}
