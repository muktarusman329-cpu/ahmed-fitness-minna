import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  formatTrainingDateTime,
  formatTrainingDay,
  formatTrainingSessionBadge,
  TRAINING_APPOINTMENT_STATUS_LABEL,
  TRAINING_PLAN_STATUS_LABEL,
  type TrainingAppointmentView,
  type TrainingPlanView,
  type TrainingProgressView,
} from "@/lib/training";
import {
  TrainingIcon,
  TrainingStatusPill,
  type TrainingStatusTone,
} from "@/components/training/TrainingStates";

type Perspective = "trainer" | "member";

function planTone(status: TrainingPlanView["status"]): TrainingStatusTone {
  return status === "active" ? "active" : "muted";
}

function sessionTone(status: TrainingAppointmentView["status"]): TrainingStatusTone {
  if (status === "scheduled") return "active";
  if (status === "completed") return "success";
  return "muted";
}

function personLabel(
  perspective: Perspective,
  memberName: string,
  memberNumber: string,
  trainerName: string,
): { title: string; meta: string } {
  if (perspective === "trainer") {
    return {
      title: memberName || "Member",
      meta: memberNumber || "Member number pending",
    };
  }
  return {
    title: trainerName ? `Coach ${trainerName}` : "Your coach",
    meta: "Assigned trainer",
  };
}

export function TrainingPlanCard({
  plan,
  perspective,
  action,
}: {
  plan: TrainingPlanView;
  perspective: Perspective;
  action?: ReactNode;
}) {
  const person = personLabel(perspective, plan.memberName, plan.memberNumber, plan.trainerName);

  return (
    <article className={`training-plan-card${plan.status === "archived" ? " is-archived" : ""}`}>
      <header className="training-plan-card__head">
        <TrainingStatusPill label={TRAINING_PLAN_STATUS_LABEL[plan.status]} tone={planTone(plan.status)} />
        <span className="training-person">
          <strong>{person.title}</strong>
          <small>{person.meta}</small>
        </span>
      </header>

      <h3>{plan.title}</h3>
      <p className="training-plan-card__goal">
        {plan.goal || "No goal was added to this plan."}
      </p>

      <dl className="training-plan-card__meta">
        <div>
          <dt>Starts</dt>
          <dd>{formatTrainingDay(plan.startDate)}</dd>
        </div>
        <div>
          <dt>Weekly rhythm</dt>
          <dd>{plan.daysPerWeek} {plan.daysPerWeek === 1 ? "day" : "days"} per week</dd>
        </div>
        {plan.endDate ? (
          <div>
            <dt>Ends</dt>
            <dd>{formatTrainingDay(plan.endDate)}</dd>
          </div>
        ) : null}
      </dl>

      <div className="training-exercise-block">
        <p className="training-exercise-block__label">
          {plan.exercises.length} {plan.exercises.length === 1 ? "exercise" : "exercises"}
        </p>
        <ol className="training-exercise-list">
          {plan.exercises.map((exercise, index) => (
            <li key={`${exercise.name}-${index}`}>
              <span className="training-exercise-list__index" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="training-exercise-list__copy">
                <strong>{exercise.name}</strong>
                <small>
                  {exercise.sets} {exercise.sets === 1 ? "set" : "sets"} × {exercise.reps}
                  {exercise.restSeconds > 0 ? ` · ${exercise.restSeconds}s rest` : ""}
                </small>
                {exercise.notes ? <em>{exercise.notes}</em> : null}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {plan.notes ? <p className="training-plan-card__notes">{plan.notes}</p> : null}
      {action ? <footer className="training-card__actions">{action}</footer> : null}
    </article>
  );
}

export function TrainingSessionCard({
  session,
  perspective,
  action,
}: {
  session: TrainingAppointmentView;
  perspective: Perspective;
  action?: ReactNode;
}) {
  const badge = formatTrainingSessionBadge(session.startsAt);
  const person = personLabel(perspective, session.memberName, session.memberNumber, session.trainerName);

  return (
    <article className={`training-session is-${session.status}`}>
      <div className="training-session__date" aria-hidden="true">
        <span>{badge.weekday}</span>
        <strong>{badge.day}</strong>
        <span>{badge.month}</span>
      </div>

      <div className="training-session__body">
        <div className="training-session__title-row">
          <h3>{session.title}</h3>
          <TrainingStatusPill
            label={TRAINING_APPOINTMENT_STATUS_LABEL[session.status]}
            tone={sessionTone(session.status)}
          />
        </div>
        <p className="training-session__time">
          {formatTrainingDateTime(session.startsAt)} · {session.durationMinutes} min
        </p>
        <p className="training-session__person">
          <TrainingIcon name="members" size="caption" />
          <span>{person.title} · {person.meta}</span>
        </p>
        {session.location ? (
          <p className="training-session__detail">
            <TrainingIcon name="location" size="caption" />
            <span>{session.location}</span>
          </p>
        ) : null}
        {session.notes ? <p className="training-session__notes">{session.notes}</p> : null}
      </div>

      {action ? <div className="training-session__actions">{action}</div> : null}
    </article>
  );
}

const METRICS: Array<{
  key: keyof Pick<
    TrainingProgressView,
    "weightKg" | "bodyFatPercent" | "chestCm" | "waistCm" | "hipsCm"
  >;
  label: string;
  unit: string;
}> = [
  { key: "weightKg", label: "Weight", unit: "kg" },
  { key: "bodyFatPercent", label: "Body fat", unit: "%" },
  { key: "chestCm", label: "Chest", unit: "cm" },
  { key: "waistCm", label: "Waist", unit: "cm" },
  { key: "hipsCm", label: "Hips", unit: "cm" },
];

export function TrainingProgressCard({
  record,
  perspective,
}: {
  record: TrainingProgressView;
  perspective: Perspective;
}) {
  const metrics = METRICS.flatMap((metric) => {
    const value = record[metric.key];
    return value === null ? [] : [{ ...metric, value }];
  });

  return (
    <article className="training-progress-card">
      <header>
        <div>
          <p className="training-progress-card__eyebrow">
            {perspective === "trainer" ? "MEMBER CHECK-IN" : "PROGRESS CHECK-IN"}
          </p>
          <h3>{formatTrainingDay(record.recordedAt)}</h3>
        </div>
        <span className="training-progress-card__person">
          {perspective === "trainer"
            ? record.memberName || "Member"
            : record.trainerName
              ? `Coach ${record.trainerName}`
              : "Your coach"}
        </span>
      </header>

      {metrics.length ? (
        <dl className="training-metric-grid">
          {metrics.map((metric) => (
            <div key={metric.key}>
              <dt>{metric.label}</dt>
              <dd>
                {metric.value.toLocaleString("en-NG", { maximumFractionDigits: 1 })}
                <span>{metric.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <EmptyState size="compact" variant="plain" headingLevel={4} title="No measurements were recorded." />
      )}

      {record.notes ? <p className="training-progress-card__notes">{record.notes}</p> : null}
    </article>
  );
}
