"use client";

import { useId, useState, type FormEvent } from "react";
import { CloseIcon } from "@/components/ui/Icons";
import { TrainingProgressCard } from "@/components/training/TrainingCards";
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
import {
  trainingDateInputValue,
  type TrainingMemberOption,
  type TrainingProgressView,
} from "@/lib/training";
import { sendTrainingMutation, useTrainingList } from "@/lib/training-client";

type MeasurementKey = "weightKg" | "bodyFatPercent" | "chestCm" | "waistCm" | "hipsCm";

type ProgressDraft = {
  memberUserId: string;
  recordedAt: string;
  weightKg: string;
  bodyFatPercent: string;
  chestCm: string;
  waistCm: string;
  hipsCm: string;
  notes: string;
};

const MEASUREMENT_FIELDS: Array<{
  key: MeasurementKey;
  label: string;
  htmlId: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}> = [
  { key: "weightKg", label: "Weight", htmlId: "weight", min: 20, max: 400, step: 0.1, unit: "kg" },
  { key: "bodyFatPercent", label: "Body fat", htmlId: "body-fat", min: 1, max: 75, step: 0.1, unit: "%" },
  { key: "chestCm", label: "Chest", htmlId: "chest", min: 20, max: 300, step: 0.1, unit: "cm" },
  { key: "waistCm", label: "Waist", htmlId: "waist", min: 20, max: 300, step: 0.1, unit: "cm" },
  { key: "hipsCm", label: "Hips", htmlId: "hips", min: 20, max: 300, step: 0.1, unit: "cm" },
];

function emptyDraft(): ProgressDraft {
  return {
    memberUserId: "",
    recordedAt: trainingDateInputValue(),
    weightKg: "",
    bodyFatPercent: "",
    chestCm: "",
    waistCm: "",
    hipsCm: "",
    notes: "",
  };
}

export function TrainerProgressPanel() {
  const { showToast } = useToast();
  const formId = useId();
  const members = useTrainingList<TrainingMemberOption>("/api/trainer/training/members");
  const [memberFilter, setMemberFilter] = useState("");
  const records = useTrainingList<TrainingProgressView>(
    memberFilter
      ? `/api/trainer/training/progress?memberUserId=${encodeURIComponent(memberFilter)}`
      : "/api/trainer/training/progress",
  );
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<ProgressDraft>(emptyDraft);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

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
      setFormError("Choose the member this record is for.");
      return;
    }
    if (!draft.recordedAt) {
      setFormError("Choose the date of this check-in.");
      return;
    }

    const payload: Record<string, unknown> = {
      memberUserId: draft.memberUserId,
      recordedAt: draft.recordedAt,
      notes: draft.notes.trim(),
    };
    let measurementCount = 0;
    for (const field of MEASUREMENT_FIELDS) {
      const raw = draft[field.key].trim();
      if (!raw) continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < field.min || value > field.max) {
        setFormError(
          `${field.label} must be between ${field.min} and ${field.max} ${field.unit}.`,
        );
        return;
      }
      payload[field.key] = value;
      measurementCount += 1;
    }
    if (!measurementCount) {
      setFormError("Add at least one measurement before saving.");
      return;
    }

    setSaving(true);
    try {
      const message = await sendTrainingMutation(
        "/api/trainer/training/progress",
        "POST",
        payload,
      );
      showToast(message);
      setMemberFilter(draft.memberUserId);
      setDraft(emptyDraft());
      setFormOpen(false);
      records.reload();
    } catch (caught) {
      setFormError(
        caught instanceof Error ? caught.message : "The progress record could not be saved.",
      );
    } finally {
      setSaving(false);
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
        eyebrow="MEASURED PROGRESS"
        title={selectedMember ? `${selectedMember.fullName}'s progress` : "All check-ins"}
        description="Log check-ins so members can see the changes behind their effort."
        action={
          <div className="training-section__actions">
            <Button
              variant="secondary"
              className="training-btn training-btn--secondary"
              onClick={() => records.reload()}
              disabled={records.loading}
            >
              Refresh
            </Button>
            <Button
              className="training-btn training-btn--primary"
              aria-expanded={formOpen}
              aria-controls={`${formId}-progress-form`}
              onClick={formOpen ? closeForm : openForm}
              icon={<TrainingIcon name="progress" size="control" />}
            >
              {formOpen ? "Close form" : "Log progress"}
            </Button>
          </div>
        }
      />

      <div className="training-toolbar">
        <Field
          id={`${formId}-member-filter`}
          label="Show records for"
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
          id={`${formId}-progress-form`}
          className="training-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="training-form__head">
            <div>
              <h3>Log a progress check-in</h3>
              <p>Record any measurements you took. Only filled fields are saved.</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="training-icon-btn"
              aria-label="Close progress form"
              onClick={closeForm}
              disabled={saving}
            >
              <CloseIcon size="control" />
            </Button>
          </div>

          <div className="training-form__grid">
            <TrainingMemberSelect
              id={`${formId}-progress-member`}
              label="Member"
              value={draft.memberUserId}
              members={members.items}
              loading={members.loading}
              disabled={saving}
              onChange={(value) => setDraft((current) => ({ ...current, memberUserId: value }))}
            />
            <TrainingField label="Check-in date" htmlFor={`${formId}-progress-date`} required>
              <TextInput
                id={`${formId}-progress-date`}
                type="date"
                value={draft.recordedAt}
                disabled={saving}
                onChange={(event) => setDraft((current) => ({ ...current, recordedAt: event.target.value }))}
              />
            </TrainingField>
            {MEASUREMENT_FIELDS.map((field) => {
              const hint = `${field.min}–${field.max} ${field.unit}`;
              return (
                <TrainingField
                  key={field.key}
                  label={`${field.label} (${field.unit})`}
                  htmlFor={`${formId}-progress-${field.htmlId}`}
                  hint={hint}
                >
                  <TextInput
                    id={`${formId}-progress-${field.htmlId}`}
                    hint={hint}
                    type="number"
                    inputMode="decimal"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={draft[field.key]}
                    disabled={saving}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                  />
                </TrainingField>
              );
            })}
            <TrainingField
              label="Notes"
              htmlFor={`${formId}-progress-notes`}
              className="training-field--full"
              hint="Optional context for this check-in."
            >
              <Textarea
                id={`${formId}-progress-notes`}
                hint="Optional context for this check-in."
                rows={3}
                maxLength={600}
                value={draft.notes}
                disabled={saving}
                placeholder="Energy levels, sleep, adherence, or next steps."
                onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
              />
            </TrainingField>
          </div>

          {formError ? <TrainingFormError message={formError} /> : null}

          <div className="training-form__actions">
            <Button type="submit" className="training-btn training-btn--primary" loading={saving}>
              Save progress record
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

      {records.loading ? (
        <TrainingLoading label="Loading progress records" count={4} />
      ) : records.error ? (
        <TrainingErrorState message={records.error} onRetry={records.reload} />
      ) : records.items.length === 0 && !formOpen ? (
        <TrainingEmptyState
          icon="progress"
          title={memberFilter ? "No progress records for this member" : "No progress records yet"}
          description={
            memberFilter
              ? "Log the first check-in to start building this member's progress history."
              : "Log a check-in after your next session. Members will see it on their training page."
          }
          action={
            members.items.length ? (
              <Button className="training-btn training-btn--primary" onClick={openForm}>
                Log a check-in
              </Button>
            ) : (
              <p className="training-state__hint">Progress records become available after a member is assigned to you.</p>
            )
          }
        />
      ) : (
        <div className="training-progress-grid">
          {records.items.map((record) => (
            <TrainingProgressCard key={record.id} record={record} perspective="trainer" />
          ))}
        </div>
      )}
    </section>
  );
}
