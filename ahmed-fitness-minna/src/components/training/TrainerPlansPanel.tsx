"use client";

import { useId, useState, type FormEvent } from "react";
import { CloseIcon, TrashIcon } from "@/components/ui/Icons";
import { TrainingPlanCard } from "@/components/training/TrainingCards";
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
import { Button } from "@/components/ui/Button";
import { Feedback } from "@/components/ui/Feedback";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { TextInput } from "@/components/ui/TextInput";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";
import { sendTrainingMutation, useTrainingList } from "@/lib/training-client";
import {
  trainingDateInputValue,
  type TrainingExercise,
  type TrainingMemberOption,
  type TrainingPlanView,
} from "@/lib/training";

type ExerciseDraft = {
  name: string;
  sets: string;
  reps: string;
  restSeconds: string;
  notes: string;
};

type PlanDraft = {
  memberUserId: string;
  title: string;
  goal: string;
  daysPerWeek: string;
  startDate: string;
  endDate: string;
  notes: string;
  exercises: ExerciseDraft[];
};

function emptyExercise(): ExerciseDraft {
  return { name: "", sets: "3", reps: "8-10", restSeconds: "60", notes: "" };
}

function emptyDraft(): PlanDraft {
  return {
    memberUserId: "",
    title: "",
    goal: "",
    daysPerWeek: "3",
    startDate: trainingDateInputValue(),
    endDate: "",
    notes: "",
    exercises: [emptyExercise()],
  };
}

export function TrainerPlansPanel() {
  const { showToast } = useToast();
  const formId = useId();
  const members = useTrainingList<TrainingMemberOption>("/api/trainer/training/members");
  const [memberFilter, setMemberFilter] = useState("");
  const plans = useTrainingList<TrainingPlanView>(
    memberFilter
      ? `/api/trainer/training/plans?memberUserId=${encodeURIComponent(memberFilter)}`
      : "/api/trainer/training/plans",
  );
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<PlanDraft>(emptyDraft);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingPlanId, setPendingPlanId] = useState<string | null>(null);

  function openForm() {
    setDraft((current) => ({
      ...emptyDraft(),
      memberUserId: current.memberUserId || memberFilter,
    }));
    setFormError("");
    setFormOpen(true);
  }

  function closeForm() {
    if (saving) return;
    setFormOpen(false);
    setFormError("");
  }

  function updateExercise(index: number, field: keyof ExerciseDraft, value: string) {
    setDraft((current) => ({
      ...current,
      exercises: current.exercises.map((exercise, exerciseIndex) =>
        exerciseIndex === index ? { ...exercise, [field]: value } : exercise,
      ),
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (!draft.memberUserId) {
      setFormError("Choose the member this plan is for.");
      return;
    }
    if (draft.title.trim().length < 2) {
      setFormError("Give the plan a clear title of at least two characters.");
      return;
    }
    if (!draft.startDate) {
      setFormError("Choose the date this plan starts.");
      return;
    }
    if (draft.endDate && draft.endDate < draft.startDate) {
      setFormError("The end date must be on or after the start date.");
      return;
    }

    const exercises: TrainingExercise[] = [];
    for (const [index, exercise] of draft.exercises.entries()) {
      if (!exercise.name.trim()) {
        setFormError(`Add a name for exercise ${index + 1}.`);
        return;
      }
      const sets = Number(exercise.sets);
      if (!Number.isInteger(sets) || sets < 1 || sets > 20) {
        setFormError(`Exercise ${index + 1} needs a whole number of sets between 1 and 20.`);
        return;
      }
      if (!exercise.reps.trim()) {
        setFormError(`Add a rep target for exercise ${index + 1}.`);
        return;
      }
      const restSeconds = exercise.restSeconds.trim() === "" ? 60 : Number(exercise.restSeconds);
      if (!Number.isInteger(restSeconds) || restSeconds < 0 || restSeconds > 900) {
        setFormError(`Exercise ${index + 1} rest must be between 0 and 900 seconds.`);
        return;
      }
      exercises.push({
        name: exercise.name.trim(),
        sets,
        reps: exercise.reps.trim(),
        restSeconds,
        notes: exercise.notes.trim(),
      });
    }

    const daysPerWeek = Number(draft.daysPerWeek);
    if (!Number.isInteger(daysPerWeek) || daysPerWeek < 1 || daysPerWeek > 7) {
      setFormError("Weekly rhythm must be between 1 and 7 days.");
      return;
    }

    setSaving(true);
    try {
      const message = await sendTrainingMutation("/api/trainer/training/plans", "POST", {
        memberUserId: draft.memberUserId,
        title: draft.title.trim(),
        goal: draft.goal.trim(),
        daysPerWeek,
        startDate: draft.startDate,
        endDate: draft.endDate,
        notes: draft.notes.trim(),
        exercises,
      });
      showToast(message);
      setMemberFilter(draft.memberUserId);
      setDraft(emptyDraft());
      setFormOpen(false);
      plans.reload();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "The plan could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePlan(plan: TrainingPlanView) {
    const nextStatus = plan.status === "active" ? "archived" : "active";
    setPendingPlanId(plan.id);
    try {
      const message = await sendTrainingMutation(
        `/api/trainer/training/plans/${encodeURIComponent(plan.id)}`,
        "PATCH",
        { status: nextStatus },
      );
      showToast(message);
      plans.reload();
    } catch (caught) {
      showToast(
        caught instanceof Error ? caught.message : "The plan could not be updated.",
        "error",
      );
    } finally {
      setPendingPlanId(null);
    }
  }

  const selectedMember = members.items.find((member) => member.userId === memberFilter);
  const filterHint =
    !members.loading && !members.error && members.items.length === 0
      ? "No members are assigned to you yet, so this filter is disabled."
      : undefined;

  return (
    <section className="training-section">
      <TrainingSectionHeader
        eyebrow="PROGRAMME LIBRARY"
        title={selectedMember ? `${selectedMember.fullName}'s plans` : "All assigned plans"}
        description="Build clear, repeatable programmes for the members assigned to you."
        action={
          <div className="training-section__actions">
            <Button
              variant="secondary"
              className="training-btn training-btn--secondary"
              onClick={() => plans.reload()}
              disabled={plans.loading}
            >
              Refresh
            </Button>
            <Button
              className="training-btn training-btn--primary"
              aria-expanded={formOpen}
              aria-controls={`${formId}-plan-form`}
              onClick={formOpen ? closeForm : openForm}
              icon={<TrainingIcon name="plan" size="control" />}
            >
              {formOpen ? "Close form" : "Create plan"}
            </Button>
          </div>
        }
      />

      <div className="training-toolbar">
        <Field
          id={`${formId}-member-filter`}
          label="Show plans for"
          className="training-filter"
          hint={filterHint}
        >
          <Select
            id={`${formId}-member-filter`}
            hint={filterHint}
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
          </Select>
        </Field>
        {members.error ? (
          <Feedback tone="error">
            {members.error}{" "}
            <Button variant="link" type="button" onClick={() => members.reload()}>
              Retry
            </Button>
          </Feedback>
        ) : null}
      </div>

      {formOpen ? (
        <form
          id={`${formId}-plan-form`}
          className="training-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="training-form__head">
            <div>
              <h3>New workout plan</h3>
              <p>Only members actively assigned to you can be selected.</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="training-icon-btn"
              aria-label="Close workout plan form"
              onClick={closeForm}
              disabled={saving}
            >
              <CloseIcon size="control" />
            </Button>
          </div>

          <div className="training-form__grid">
            <TrainingMemberSelect
              id={`${formId}-plan-member`}
              label="Member"
              value={draft.memberUserId}
              members={members.items}
              loading={members.loading}
              disabled={saving}
              onChange={(value) => setDraft((current) => ({ ...current, memberUserId: value }))}
            />
            <TrainingField
              label="Plan title"
              htmlFor={`${formId}-plan-title`}
              required
            >
              <TextInput
                id={`${formId}-plan-title`}
                value={draft.title}
                maxLength={120}
                disabled={saving}
                placeholder="Strength foundation"
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              />
            </TrainingField>
            <TrainingField
              label="Goal"
              htmlFor={`${formId}-plan-goal`}
              className="training-field--full"
              hint="What should this plan help the member achieve?"
            >
              <TextInput
                id={`${formId}-plan-goal`}
                hint="What should this plan help the member achieve?"
                value={draft.goal}
                maxLength={300}
                disabled={saving}
                placeholder="Build full-body strength three days a week"
                onChange={(event) => setDraft((current) => ({ ...current, goal: event.target.value }))}
              />
            </TrainingField>
            <TrainingField label="Days per week" htmlFor={`${formId}-plan-days`} required>
              <TextInput
                id={`${formId}-plan-days`}
                type="number"
                inputMode="numeric"
                min={1}
                max={7}
                value={draft.daysPerWeek}
                disabled={saving}
                onChange={(event) => setDraft((current) => ({ ...current, daysPerWeek: event.target.value }))}
              />
            </TrainingField>
            <TrainingField label="Start date" htmlFor={`${formId}-plan-start`} required>
              <TextInput
                id={`${formId}-plan-start`}
                type="date"
                value={draft.startDate}
                disabled={saving}
                onChange={(event) => setDraft((current) => ({ ...current, startDate: event.target.value }))}
              />
            </TrainingField>
            <TrainingField label="End date" htmlFor={`${formId}-plan-end`} hint="Optional">
              <TextInput
                id={`${formId}-plan-end`}
                hint="Optional"
                type="date"
                min={draft.startDate || undefined}
                value={draft.endDate}
                disabled={saving}
                onChange={(event) => setDraft((current) => ({ ...current, endDate: event.target.value }))}
              />
            </TrainingField>
            <TrainingField label="Notes" htmlFor={`${formId}-plan-notes`} className="training-field--full">
              <Textarea
                id={`${formId}-plan-notes`}
                rows={3}
                maxLength={1200}
                value={draft.notes}
                disabled={saving}
                placeholder="Warm-up guidance, progression rules, or anything the member should know."
                onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
              />
            </TrainingField>
          </div>

          <fieldset className="training-exercise-builder" disabled={saving}>
            <legend>Exercises</legend>
            {draft.exercises.map((exercise, index) => (
              <div className="training-exercise-row" key={index}>
                <TrainingField
                  label={`Exercise ${index + 1}`}
                  htmlFor={`${formId}-exercise-name-${index}`}
                  required
                >
                  <TextInput
                    id={`${formId}-exercise-name-${index}`}
                    value={exercise.name}
                    maxLength={120}
                    placeholder="Goblet squat"
                    onChange={(event) => updateExercise(index, "name", event.target.value)}
                  />
                </TrainingField>
                <TrainingField label="Sets" htmlFor={`${formId}-exercise-sets-${index}`} required>
                  <TextInput
                    id={`${formId}-exercise-sets-${index}`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={20}
                    value={exercise.sets}
                    onChange={(event) => updateExercise(index, "sets", event.target.value)}
                  />
                </TrainingField>
                <TrainingField label="Reps" htmlFor={`${formId}-exercise-reps-${index}`} required>
                  <TextInput
                    id={`${formId}-exercise-reps-${index}`}
                    value={exercise.reps}
                    maxLength={40}
                    placeholder="8-10"
                    onChange={(event) => updateExercise(index, "reps", event.target.value)}
                  />
                </TrainingField>
                <TrainingField label="Rest (sec)" htmlFor={`${formId}-exercise-rest-${index}`}>
                  <TextInput
                    id={`${formId}-exercise-rest-${index}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={900}
                    value={exercise.restSeconds}
                    onChange={(event) => updateExercise(index, "restSeconds", event.target.value)}
                  />
                </TrainingField>
                <TrainingField
                  label="Cue (optional)"
                  htmlFor={`${formId}-exercise-notes-${index}`}
                  className="training-field--exercise-note"
                >
                  <TextInput
                    id={`${formId}-exercise-notes-${index}`}
                    value={exercise.notes}
                    maxLength={300}
                    placeholder="Keep the chest tall"
                    onChange={(event) => updateExercise(index, "notes", event.target.value)}
                  />
                </TrainingField>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="training-icon-btn training-exercise-row__remove"
                  aria-label={`Remove exercise ${index + 1}`}
                  disabled={draft.exercises.length === 1}
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      exercises: current.exercises.filter((_, exerciseIndex) => exerciseIndex !== index),
                    }))
                  }
                >
                    <TrashIcon size="control" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              className="training-btn training-btn--quiet"
              disabled={draft.exercises.length >= 30}
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  exercises: [...current.exercises, emptyExercise()],
                }))
              }
            >
              Add another exercise
            </Button>
          </fieldset>

          {formError ? <TrainingFormError message={formError} /> : null}

          <div className="training-form__actions">
            <Button type="submit" className="training-btn training-btn--primary" loading={saving}>
              Save workout plan
            </Button>
            <Button
              variant="secondary"
              className="training-btn training-btn--secondary"
              onClick={closeForm}
              disabled={saving}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {plans.loading ? (
        <TrainingLoading label="Loading workout plans" count={4} />
      ) : plans.error ? (
        <TrainingErrorState message={plans.error} onRetry={plans.reload} />
      ) : plans.items.length === 0 && !formOpen ? (
        <TrainingEmptyState
          icon="plan"
          title={memberFilter ? "No plans for this member yet" : "No workout plans yet"}
          description={
            memberFilter
              ? "Create a plan to give this member a clear programme to follow."
              : "Create your first programme for an assigned member. It will appear here immediately."
          }
          action={
            members.items.length ? (
              <Button className="training-btn training-btn--primary" onClick={openForm}>
                Create a plan
              </Button>
            ) : (
              <p className="training-state__hint">Plans become available after a member is assigned to you.</p>
            )
          }
        />
      ) : (
        <div className="training-plan-grid">
          {plans.items.map((plan) => (
            <TrainingPlanCard
              key={plan.id}
              plan={plan}
              perspective="trainer"
              action={
                <Button
                  type="button"
                  variant="secondary"
                  className="training-btn training-btn--quiet"
                  disabled={pendingPlanId === plan.id}
                  onClick={() => void togglePlan(plan)}
                >
                  {pendingPlanId === plan.id
                    ? "Updating..."
                    : plan.status === "active"
                      ? "Archive plan"
                      : "Reactivate plan"}
                </Button>
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
