"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { InlineActionPanel } from "@/components/admin/InlineActionPanel";
import type { MembershipPlanDirectoryEntry } from "@/server/membership-service";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { TextInput } from "@/components/ui/TextInput";
import { formatNaira } from "@/lib/format";

type Props = {
  plans: MembershipPlanDirectoryEntry[];
  total: number;
  canWrite: boolean;
};

type PlanFormState = {
  name: string;
  description: string;
  priceNaira: string;
  duration: string;
  durationUnit: "day" | "week" | "month" | "year";
  benefits: string;
  allowedWeekdays: number[];
  timeWindows: string;
  timezone: string;
  allowedFacilityIds: string;
  displayOrder: string;
};

const blankForm: PlanFormState = {
  name: "",
  description: "",
  priceNaira: "",
  duration: "",
  durationUnit: "month",
  benefits: "",
  allowedWeekdays: [],
  timeWindows: "",
  timezone: "",
  allowedFacilityIds: "",
  displayOrder: "0",
};

const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const durationUnits = ["day", "week", "month", "year"] as const;

function isDurationUnit(value: string): value is PlanFormState["durationUnit"] {
  return durationUnits.some((unit) => unit === value);
}

function responseMessage(value: unknown): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "message" in value &&
    typeof value.message === "string"
  ) {
    return value.message;
  }
  return null;
}

export function MembershipPlansPanel({ plans, total, canWrite }: Props) {
  const router = useRouter();
  const { showToast } = useToast();
  const [form, setForm] = useState<PlanFormState>(blankForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  function resetForm() {
    setForm(blankForm);
    setEditingId(null);
  }

  function editPlan(plan: MembershipPlanDirectoryEntry) {
    setEditingId(plan.id);
    setForm({
      name: plan.name,
      description: plan.description,
      priceNaira: String(plan.priceNaira),
      duration: String(plan.duration),
      durationUnit: plan.durationUnit,
      benefits: plan.benefits.join("\n"),
      allowedWeekdays: plan.accessRestrictions.allowedWeekdays,
      timeWindows: plan.accessRestrictions.timeWindows
        .map((window) => `${window.start}-${window.end}`)
        .join("\n"),
      timezone: plan.accessRestrictions.timezone,
      allowedFacilityIds: plan.accessRestrictions.allowedFacilityIds.join("\n"),
      displayOrder: String(plan.displayOrder),
    });
    setMessage("");
    setFormOpen(true);
  }

  function closeForm() {
    resetForm();
    setFormOpen(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setFailed(false);
    const timeWindows = form.timeWindows
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [start = "", end = ""] = line.split("-");
        return { start: start.trim(), end: end.trim() };
      });
    const body = {
      name: form.name,
      description: form.description,
      priceNaira: Number(form.priceNaira),
      duration: Number(form.duration),
      durationUnit: form.durationUnit,
      benefits: form.benefits.split(/\r?\n/).map((benefit) => benefit.trim()).filter(Boolean),
      accessRestrictions: {
        allowedWeekdays: form.allowedWeekdays,
        timeWindows,
        timezone: form.timezone.trim(),
        allowedFacilityIds: form.allowedFacilityIds
          .split(/\r?\n/)
          .map((facility) => facility.trim())
          .filter(Boolean),
      },
      displayOrder: Number(form.displayOrder),
    };

    try {
      const response = await fetch(
        editingId ? `/api/admin/membership-plans/${encodeURIComponent(editingId)}` : "/api/admin/membership-plans",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(result) ?? "Membership plan could not be saved.");
      const successMessage = editingId ? "Membership plan updated." : "Draft membership plan created.";
      setMessage(successMessage);
      showToast({ title: successMessage, variant: "success" });
      resetForm();
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Membership plan could not be saved.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Plan could not be saved", description: message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(plan: MembershipPlanDirectoryEntry, status: "draft" | "published" | "archived") {
    if (status === "archived" && !window.confirm(`Archive “${plan.name}”? Existing subscriptions will retain their saved plan details.`)) {
      return;
    }
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(
        `/api/admin/membership-plans/${encodeURIComponent(plan.id)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(result) ?? "Plan status could not be changed.");
      setMessage(`Plan status changed to ${status}.`);
      showToast({ title: "Plan status updated", description: `This plan is now ${status}.`, variant: "success" });
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Plan status could not be changed.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Plan status could not be changed", description: message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {canWrite ? (
        <InlineActionPanel
          actionLabel="Create plan"
          eyebrow={editingId ? "EDIT PLAN" : "PLAN SETUP"}
          title={editingId ? "Update membership plan" : "Create a plan"}
          hint="Plans start as drafts. Enter only LAMAR FITNESS prices and benefits confirmed by the owner."
          open={formOpen}
          onOpenChange={(next) => {
            if (!next) resetForm();
            setFormOpen(next);
          }}
        >
          <form className="membership-plan-form" onSubmit={submit}>
            <Field id="membership-plan-name" label="Plan name" className="people-field">
              <TextInput
                id="membership-plan-name"
                className="auth-input"
                value={form.name}
                minLength={2}
                maxLength={100}
                required
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field id="membership-plan-description" label="Description" className="people-field">
              <Textarea
                id="membership-plan-description"
                className="auth-input settings-textarea"
                value={form.description}
                maxLength={2000}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
            <div className="membership-form-grid">
              <Field id="membership-plan-price" label="Price (NGN)" className="people-field">
                <TextInput
                  id="membership-plan-price"
                  className="auth-input"
                  type="number"
                  min="1"
                  step="1"
                  value={form.priceNaira}
                  required
                  onChange={(event) => setForm({ ...form, priceNaira: event.target.value })}
                />
              </Field>
              <Field id="membership-plan-duration" label="Duration" className="people-field">
                <TextInput
                  id="membership-plan-duration"
                  className="auth-input"
                  type="number"
                  min="1"
                  step="1"
                  value={form.duration}
                  required
                  onChange={(event) => setForm({ ...form, duration: event.target.value })}
                />
              </Field>
              <Field id="membership-plan-duration-unit" label="Duration unit" className="people-field">
                <Select
                  id="membership-plan-duration-unit"
                  className="auth-input"
                  value={form.durationUnit}
                  onChange={(event) => {
                    if (isDurationUnit(event.target.value)) {
                      setForm({ ...form, durationUnit: event.target.value });
                    }
                  }}
                >
                  <option value="day">Days</option>
                  <option value="week">Weeks</option>
                  <option value="month">Months</option>
                  <option value="year">Years</option>
                </Select>
              </Field>
              <Field id="membership-plan-display-order" label="Display order" className="people-field">
                <TextInput
                  id="membership-plan-display-order"
                  className="auth-input"
                  type="number"
                  min="0"
                  step="1"
                  value={form.displayOrder}
                  onChange={(event) => setForm({ ...form, displayOrder: event.target.value })}
                />
              </Field>
            </div>
            <Field id="membership-plan-benefits" label="Benefits" hint="One per line" className="people-field">
              <Textarea
                id="membership-plan-benefits"
                className="auth-input settings-textarea"
                hint="One per line"
                value={form.benefits}
                onChange={(event) => setForm({ ...form, benefits: event.target.value })}
              />
            </Field>
            <fieldset className="membership-restrictions">
              <legend>Optional access restrictions</legend>
              <p>Leave unconfigured for unrestricted facility access. Restrictions require the correct IANA time zone.</p>
              <div className="membership-weekdays">
                {weekdays.map((day, index) => (
                  <label key={day}>
                    <input
                      type="checkbox"
                      checked={form.allowedWeekdays.includes(index)}
                      onChange={(event) => setForm({
                        ...form,
                        allowedWeekdays: event.target.checked
                          ? [...form.allowedWeekdays, index].sort()
                          : form.allowedWeekdays.filter((weekday) => weekday !== index),
                      })}
                    />
                    {day}
                  </label>
                ))}
              </div>
              <div className="membership-form-grid">
                <Field
                  id="membership-plan-time-windows"
                  label="Allowed time windows"
                  hint="One HH:mm-HH:mm window per line"
                  className="people-field"
                >
                  <Textarea
                    id="membership-plan-time-windows"
                    className="auth-input settings-textarea"
                    hint="One HH:mm-HH:mm window per line"
                    value={form.timeWindows}
                    onChange={(event) => setForm({ ...form, timeWindows: event.target.value })}
                  />
                </Field>
                <Field
                  id="membership-plan-facility-ids"
                  label="Facility IDs"
                  hint="One configured facility ID per line"
                  className="people-field"
                >
                  <Textarea
                    id="membership-plan-facility-ids"
                    className="auth-input settings-textarea"
                    hint="One configured facility ID per line"
                    value={form.allowedFacilityIds}
                    onChange={(event) => setForm({ ...form, allowedFacilityIds: event.target.value })}
                  />
                </Field>
              </div>
              <Field id="membership-plan-timezone" label="IANA time zone" className="people-field">
                <TextInput
                  id="membership-plan-timezone"
                  className="auth-input"
                  placeholder="e.g. Africa/Lagos"
                  value={form.timezone}
                  onChange={(event) => setForm({ ...form, timezone: event.target.value })}
                />
              </Field>
            </fieldset>
            <div className="membership-form-actions">
              <Button className="admin-primary-action" type="submit" disabled={busy}>
                {busy ? "Saving…" : editingId ? "Save changes" : "Save as draft"}
              </Button>
              {editingId ? <Button variant="secondary" type="button" onClick={closeForm} disabled={busy}>Cancel editing</Button> : null}
            </div>
            {message ? <Feedback tone={failed ? "error" : "info"}>{message}</Feedback> : null}
          </form>
        </InlineActionPanel>
      ) : null}

      <section className="people-card" aria-labelledby="membership-plan-list-title">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">MEMBERSHIP CATALOG</p>
            <h2 id="membership-plan-list-title">Configured plans</h2>
          </div>
          <span className="people-count">{total.toLocaleString("en-NG")} records</span>
        </div>
        {!formOpen && message ? <Feedback tone={failed ? "error" : "info"}>{message}</Feedback> : null}
        {plans.length ? (
          <div className="membership-plan-list">
            {plans.map((plan) => (
              <article className="membership-plan-card" key={plan.id}>
                <div className="membership-plan-card__heading">
                  <div>
                    <span className={`people-status people-status--${plan.status}`}>{plan.status}</span>
                    <h3>{plan.name}</h3>
                  </div>
                  <strong>{formatNaira(plan.priceNaira)}</strong>
                </div>
                <p>{plan.description || "No description entered."}</p>
                <p className="membership-plan-meta">{plan.duration} {plan.durationUnit}{plan.duration === 1 ? "" : "s"}</p>
                {plan.benefits.length ? (
                  <ul className="membership-benefits">
                    {plan.benefits.map((benefit, index) => <li key={`${plan.id}-${index}`}>{benefit}</li>)}
                  </ul>
                ) : <p>No benefits configured.</p>}
                <p className="membership-plan-meta">
                  {plan.accessRestrictions.allowedWeekdays.length ||
                  plan.accessRestrictions.timeWindows.length ||
                  plan.accessRestrictions.allowedFacilityIds.length
                    ? "Access restrictions configured"
                    : "No access restrictions"}
                </p>
                {canWrite ? (
                  <div className="membership-form-actions">
                    {plan.status !== "archived" ? (
                      <>
                        <Button variant="secondary" type="button" disabled={busy} onClick={() => editPlan(plan)}>Edit</Button>
                        <Button variant="secondary" type="button" disabled={busy} onClick={() => void changeStatus(plan, plan.status === "published" ? "draft" : "published")}>
                          {plan.status === "published" ? "Unpublish" : "Publish"}
                        </Button>
                        <Button variant="danger" type="button" disabled={busy} onClick={() => void changeStatus(plan, "archived")}>Archive</Button>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            variant="inset"
            size="compact"
            headingLevel={3}
            title="No membership plans are configured."
            body="Only owner-confirmed plan details will be shown here. No sample prices or benefits are added."
          />
        )}
      </section>
    </>
  );
}
