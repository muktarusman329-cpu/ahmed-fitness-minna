export type TrainingPlanStatus = "active" | "archived";
export type TrainingAppointmentStatus = "scheduled" | "completed" | "cancelled";

export type TrainingExercise = {
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  notes: string;
};

export type TrainingPlanView = {
  id: string;
  memberUserId: string;
  memberName: string;
  memberNumber: string;
  trainerName: string;
  title: string;
  goal: string;
  status: TrainingPlanStatus;
  daysPerWeek: number;
  startDate: string;
  endDate: string;
  notes: string;
  exercises: TrainingExercise[];
  createdAt: string;
  updatedAt: string;
};

export type TrainingAppointmentView = {
  id: string;
  memberUserId: string;
  memberName: string;
  memberNumber: string;
  trainerName: string;
  title: string;
  startsAt: string;
  durationMinutes: number;
  location: string;
  notes: string;
  status: TrainingAppointmentStatus;
  createdAt: string;
};

export type TrainingProgressView = {
  id: string;
  memberUserId: string;
  memberName: string;
  memberNumber: string;
  trainerName: string;
  recordedAt: string;
  weightKg: number | null;
  bodyFatPercent: number | null;
  chestCm: number | null;
  waistCm: number | null;
  hipsCm: number | null;
  notes: string;
  createdAt: string;
};

export type TrainingMemberOption = {
  userId: string;
  fullName: string;
  memberNumber: string;
  assignedAt?: string;
};

export const TRAINING_PLAN_STATUS_LABEL: Record<TrainingPlanStatus, string> = {
  active: "Active",
  archived: "Archived",
};

export const TRAINING_APPOINTMENT_STATUS_LABEL: Record<TrainingAppointmentStatus, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
};

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Lagos",
});
const DATE_FORMATTER = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium",
  timeZone: "Africa/Lagos",
});
const TIME_FORMATTER = new Intl.DateTimeFormat("en-NG", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});
const WEEKDAY_FORMATTER = new Intl.DateTimeFormat("en-NG", {
  weekday: "short",
  timeZone: "Africa/Lagos",
});
const DAY_FORMATTER = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  timeZone: "Africa/Lagos",
});
const MONTH_FORMATTER = new Intl.DateTimeFormat("en-NG", {
  month: "short",
  timeZone: "Africa/Lagos",
});

export function formatTrainingDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date pending" : DATE_TIME_FORMATTER.format(date);
}

export function formatTrainingTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Time pending" : TIME_FORMATTER.format(date);
}

export function formatTrainingDay(value: string): string {
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? "Date pending" : DATE_FORMATTER.format(date);
}

export function formatTrainingSessionBadge(value: string): {
  weekday: string;
  day: string;
  month: string;
} {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { weekday: "TBD", day: "--", month: "---" };
  }
  return {
    weekday: WEEKDAY_FORMATTER.format(date).toUpperCase(),
    day: DAY_FORMATTER.format(date),
    month: MONTH_FORMATTER.format(date).toUpperCase(),
  };
}

export function trainingDateInputValue(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Africa/Lagos",
  }).formatToParts(date);
  const pick = (type: "year" | "month" | "day") =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

export function trainingSessionInputValue(): string {
  const next = new Date();
  next.setDate(next.getDate() + 1);
  next.setHours(9, 0, 0, 0);
  next.setMinutes(next.getMinutes() - next.getTimezoneOffset());
  return next.toISOString().slice(0, 16);
}
