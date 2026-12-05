"use client";

import { useId, useState, type FormEvent } from "react";
import { TrainingSessionCard } from "@/components/training/TrainingCards";
import {
  TrainingField,
  TrainingFormError,
  TrainingMemberSelect,
} from "@/components/training/TrainingFormControls";
import {
  TrainingEmptyState,
  TrainingErrorState,
  TrainingIcon,
  TrainingLoading,
  TrainingSectionHeader,
} from "@/components/training/TrainingStates";
import { useToast } from "@/components/ui/ToastProvider";
import {
  trainingSessionInputValue,
  type TrainingAppointmentStatus,
  type TrainingAppointmentView,
  type TrainingMemberOption,
} from "@/lib/training";
import { sendTrainingMutation, useTrainingList } from "@/lib/training-client";

type SessionDraft = {
  memberUserId: string;
  title: string;
  startsAt: string;
  durationMinutes: string;
  location: string;
  notes: string;
};

function emptyDraft(): SessionDraft {
  return {
    memberUserId: "",
    title: "",
    startsAt: trainingSessionInputValue(),
    durationMinutes: "60",
    location: "",
    notes: "",
  };
}

export function TrainerSchedulePanel() {
  const { showToast } = useToast();
  const formId = useId();
  const members = useTrainingList<TrainingMemberOption>("/api/trainer/training/members");
  const [memberFilter, setMemberFilter] = useState("");
  const sessions = useTrainingList<TrainingAppointmentView>(
    memberFilter
      ? `/api/trainer/training/appointments?memberUserId=${encodeURIComponent(memberFilter)}`
      : "/api/trainer/training/appointments",
  );
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<SessionDraft>(emptyDraft);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingSession, setPendingSession] = useState<{
    id: string;
    status: TrainingAppointmentStatus;
  } | null>(null);

  function openForm() {
    setDraft({ ...emptyDraft(), memberUserId: memberFilter });
    setFormError("");
    setFormOpen(true);
  }

  function closeForm() {
    if (saving) return;
    setFormOpen(false);
    setFormError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (!draft.memberUserId) {
      setFormError("Choose the member this session is for.");
      return;
    }
    if (draft.title.trim().length < 2) {
      setFormError("Give the session a clear title of at least two characters.");
      return;
    }
    const startsAt = new Date(draft.startsAt);
    if (!draft.startsAt || Number.isNaN(startsAt.getTime())) {
      setFormError("Choose a valid session date and time.");
      return;
    }
    const durationMinutes = Number(draft.durationMinutes);
    if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
      setFormError("Session length must be between 15 and 240 minutes.");
      return;
    }

    setSaving(true);
    try {
      const message = await sendTrainingMutation(
        "/api/trainer/training/appointments",
        "POST",
        {
          memberUserId: draft.memberUserId,
          title: draft.title.trim(),
          startsAt: startsAt.toISOString(),
          durationMinutes,
          location: draft.location.trim(),
          notes: draft.notes.trim(),
        },
      );
      showToast(message);
      setMemberFilter(draft.memberUserId);
      setDraft(emptyDraft());
      setFormOpen(false);
      sessions.reload();
    } catch (caught) {
      setFormError(
        caught instanceof Error ? caught.message : "The session could not be scheduled.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(
    session: TrainingAppointmentView,
    status: TrainingAppointmentStatus,
  ) {
    if (
      status === "cancelled" &&
      !window.confirm("Cancel this training session? This cannot be undone.")
    ) {
      return;
    }
    setPendingSession({ id: session.id, status });
    try {
      const message = await sendTrainingMutation(
        `/api/trainer/training/appointments/${encodeURIComponent(session.id)}`,
        "PATCH",
        { status },
      );
      showToast(message);
      sessions.reload();
    } catch (caught) {
      showToast(
        caught instanceof Error ? caught.message : "The session could not be updated.",
        "error",
      );
    } finally {
      setPendingSession(null);
    }
  }

  const now = Date.now();
  const upcoming = sessions.items
    .filter(
      (session) =>
        session.status === "scheduled" && new Date(session.startsAt).getTime() >= now,
    )
    .sort((left, right) => left.startsAt.localeCompare(right.startsAt));
  const upcomingIds = new Set(upcoming.map((session) => session.id));
  const history = sessions.items
    .filter((session) => !upcomingIds.has(session.id))
    .sort((left, right) => right.startsAt.localeCompare(left.startsAt));
  const selectedMember = members.items.find((member) => member.userId === memberFilter);

  function renderSession(session: TrainingAppointmentView) {
    const isPending = pendingSession?.id === session.id;
    return (
      <TrainingSessionCard
        key={session.id}
        session={session}
        perspective="trainer"
        action={
          session.status === "scheduled" ? (
            <div className="training-session__action-group">
              <button
                type="button"
                className="training-btn training-btn--primary training-btn--compact"
                disabled={isPending}
                onClick={() => void updateStatus(session, "completed")}
              >
                {isPending && pendingSession?.status === "completed"
                  ? "Saving..."
                  : "Mark completed"}
              </button>
              <button
                type="button"
                className="training-btn training-btn--danger training-btn--compact"
                disabled={isPending}
                onClick={() => void updateStatus(session, "cancelled")}
              >
                {isPending && pendingSession?.status === "cancelled"
                  ? "Cancelling..."
                  : "Cancel session"}
              </button>
            </div>
          ) : null
        }
      />
    );
  }

  return (
    <section className="training-section">
      <TrainingSectionHeader
        eyebrow="COACHING CALENDAR"
        title={selectedMember ? `${selectedMember.fullName}'s sessions` : "Upcoming and past sessions"}
        description="Schedule one-to-one training sessions and keep every session's outcome current."
        action={
          <div className="training-section__actions">
            <button
              type="button"
              className="training-btn training-btn--secondary"
              onClick={() => sessions.reload()}
              disabled={sessions.loading}
            >
              Refresh
            </button>
            <button
              type="button"
              className="training-btn training-btn--primary"
              aria-expanded={formOpen}
              aria-controls={`${formId}-session-form`}
              onClick={formOpen ? closeForm : openForm}
            >
              <TrainingIcon name="calendar" size={17} />
              {formOpen ? "Close form" : "Schedule session"}
            </button>
          </div>
        }
      />

      <div className="training-toolbar">
        <div className="training-filter">
          <label htmlFor={`${formId}-member-filter`}>Show sessions for</label>
          <select
            id={`${formId}-member-filter`}
            value={memberFilter}
            disabled={members.loading || members.items.length === 0}
            onChange={(event) => setMemberFilter(event.target.value)}
          >
            <option value="">All assigned members</option>
            {members.items.map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.fullName}
              </option>
            ))}
          </select>
          {!members.loading && !members.error && members.items.length === 0 ? (
            <p className="training-filter__hint">
              No members are assigned to you yet, so this filter is disabled.
            </p>
          ) : null}
        </div>
        {members.error ? (
          <p className="training-inline-error" role="alert">
            {members.error}{" "}
            <button type="button" onClick={() => members.reload()}>Retry</button>
          </p>
        ) : null}
      </div>

      {formOpen ? (
        <form
          id={`${formId}-session-form`}
          className="training-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="training-form__head">
            <div>
              <h3>Schedule a training session</h3>
              <p>The session appears on both your schedule and the member&apos;s training page.</p>
            </div>
            <button
              type="button"
              className="training-icon-btn"
              aria-label="Close session form"
              onClick={closeForm}
              disabled={saving}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          <div className="training-form__grid">
            <TrainingMemberSelect
              id={`${formId}-session-member`}
              label="Member"
              value={draft.memberUserId}
              members={members.items}
              loading={members.loading}
              disabled={saving}
              onChange={(value) => setDraft((current) => ({ ...current, memberUserId: value }))}
            />
            <TrainingField label="Session title" htmlFor={`${formId}-session-title`} required>
              <input
                id={`${formId}-session-title`}
                value={draft.title}
                maxLength={120}
                disabled={saving}
                placeholder="Upper body strength"
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              />
            </TrainingField>
            <TrainingField label="Date and time" htmlFor={`${formId}-session-start`} required>
              <input
                id={`${formId}-session-start`}
                type="datetime-local"
                value={draft.startsAt}
                disabled={saving}
                onChange={(event) => setDraft((current) => ({ ...current, startsAt: event.target.value }))}
              />
            </TrainingField>
            <TrainingField label="Duration (minutes)" htmlFor={`${formId}-session-duration`} required>
              <input
                id={`${formId}-session-duration`}
                type="number"
                inputMode="numeric"
                min={15}
                max={240}
                step={15}
                value={draft.durationMinutes}
                disabled={saving}
                onChange={(event) => setDraft((current) => ({ ...current, durationMinutes: event.target.value }))}
              />
            </TrainingField>
            <TrainingField label="Location" htmlFor={`${formId}-session-location`} hint="Optional">
              <input
                id={`${formId}-session-location`}
                value={draft.location}
                maxLength={120}
                disabled={saving}
                placeholder="Main floor"
                onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))}
              />
            </TrainingField>
            <TrainingField label="Session notes" htmlFor={`${formId}-session-notes`} className="training-field--full">
              <textarea
                id={`${formId}-session-notes`}
                rows={3}
                maxLength={600}
                value={draft.notes}
                disabled={saving}
                placeholder="Focus points, equipment to prepare, or a reminder for the member."
                onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
              />
            </TrainingField>
          </div>

          {formError ? <TrainingFormError message={formError} /> : null}

          <div className="training-form__actions">
            <button type="submit" className="training-btn training-btn--primary" disabled={saving}>
              {saving ? "Scheduling..." : "Schedule session"}
            </button>
            <button
              type="button"
              className="training-btn training-btn--secondary"
              onClick={closeForm}
              disabled={saving}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {sessions.loading ? (
        <TrainingLoading label="Loading training schedule" count={4} />
      ) : sessions.error ? (
        <TrainingErrorState message={sessions.error} onRetry={sessions.reload} />
      ) : sessions.items.length === 0 && !formOpen ? (
        <TrainingEmptyState
          icon="calendar"
          title={memberFilter ? "No sessions for this member yet" : "No sessions scheduled yet"}
          description={
            memberFilter
              ? "Schedule the next one-to-one session with this member."
              : "Create a session and it will appear here, and on the member's training page."
          }
          action={
            members.items.length ? (
              <button type="button" className="training-btn training-btn--primary" onClick={openForm}>
                Schedule a session
              </button>
            ) : (
              <p className="training-state__hint">Sessions become available after a member is assigned to you.</p>
            )
          }
        />
      ) : (
        <div className="training-schedule-groups">
          <div className="training-schedule-group">
            <h3>Upcoming</h3>
            {upcoming.length ? (
              <div className="training-session-list">{upcoming.map(renderSession)}</div>
            ) : (
              <p className="training-schedule-group__empty">No upcoming sessions.</p>
            )}
          </div>
          {history.length ? (
            <div className="training-schedule-group">
              <h3>Past and closed</h3>
              <div className="training-session-list">{history.map(renderSession)}</div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
