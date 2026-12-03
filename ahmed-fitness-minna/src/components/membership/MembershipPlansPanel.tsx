"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MembershipPlanDirectoryEntry } from "@/server/membership-service";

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

function formatNaira(amount: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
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
  const [form, setForm] = useState<PlanFormState>(blankForm);
  const [editingId, setEditingId] = useState<string | null>(null);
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
      setMessage(editingId ? "Membership plan updated." : "Draft membership plan created.");
      resetForm();
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Membership plan could not be saved.");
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
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Plan status could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {canWrite ? (
        <section className="people-card membership-form-card" aria-labelledby="membership-plan-form-title">
          <p className="dashboard-empty__index">{editingId ? "EDIT PLAN" : "PLAN SETUP"}</p>
          <h2 id="membership-plan-form-title">{editingId ? "Update membership plan" : "Create a plan"}</h2>
          <p>
            Plans start as drafts. Enter only AHMED FITNESS prices and benefits confirmed by the owner.
          </p>
          <form className="membership-plan-form" onSubmit={submit}>
            <label className="people-field">
              <span>Plan name</span>
              <input className="auth-input" value={form.name} minLength={2} maxLength={100} required onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </label>
            <label className="people-field">
              <span>Description</span>
              <textarea className="auth-input settings-textarea" value={form.description} maxLength={2000} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </label>
            <div className="membership-form-grid">
              <label className="people-field">
                <span>Price (NGN)</span>
                <input className="auth-input" type="number" min="1" step="1" value={form.priceNaira} required onChange={(event) => setForm({ ...form, priceNaira: event.target.value })} />
              </label>
              <label className="people-field">
                <span>Duration</span>
                <input className="auth-input" type="number" min="1" step="1" value={form.duration} required onChange={(event) => setForm({ ...form, duration: event.target.value })} />
              </label>
              <label className="people-field">
                <span>Duration unit</span>
                <select className="auth-input" value={form.durationUnit} onChange={(event) => {
                  if (isDurationUnit(event.target.value)) {
                    setForm({ ...form, durationUnit: event.target.value });
                  }
                }}>
                  <option value="day">Days</option>
                  <option value="week">Weeks</option>
                  <option value="month">Months</option>
                  <option value="year">Years</option>
                </select>
              </label>
              <label className="people-field">
                <span>Display order</span>
                <input className="auth-input" type="number" min="0" step="1" value={form.displayOrder} onChange={(event) => setForm({ ...form, displayOrder: event.target.value })} />
              </label>
            </div>
            <label className="people-field">
              <span>Benefits <small>One per line</small></span>
              <textarea className="auth-input settings-textarea" value={form.benefits} onChange={(event) => setForm({ ...form, benefits: event.target.value })} />
            </label>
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
                <label className="people-field">
                  <span>Allowed time windows <small>One HH:mm-HH:mm window per line</small></span>
                  <textarea className="auth-input settings-textarea" value={form.timeWindows} onChange={(event) => setForm({ ...form, timeWindows: event.target.value })} />
                </label>
                <label className="people-field">
                  <span>Facility IDs <small>One configured facility ID per line</small></span>
                  <textarea className="auth-input settings-textarea" value={form.allowedFacilityIds} onChange={(event) => setForm({ ...form, allowedFacilityIds: event.target.value })} />
                </label>
              </div>
              <label className="people-field">
                <span>IANA time zone</span>
                <input className="auth-input" placeholder="e.g. Africa/Lagos" value={form.timezone} onChange={(event) => setForm({ ...form, timezone: event.target.value })} />
              </label>
            </fieldset>
            <div className="membership-form-actions">
              <button className="settings-save" type="submit" disabled={busy}>
                {busy ? "Saving…" : editingId ? "Save changes" : "Save as draft"}
              </button>
              {editingId ? <button className="settings-secondary" type="button" onClick={resetForm} disabled={busy}>Cancel editing</button> : null}
            </div>
            {message ? <p className={failed ? "settings-feedback settings-feedback--error" : "settings-feedback"} role="status">{message}</p> : null}
          </form>
        </section>
      ) : null}

      <section className="people-card" aria-labelledby="membership-plan-list-title">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">MEMBERSHIP CATALOG</p>
            <h2 id="membership-plan-list-title">Configured plans</h2>
          </div>
          <span className="people-count">{total.toLocaleString("en-NG")} records</span>
        </div>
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
                        <button className="settings-secondary" type="button" disabled={busy} onClick={() => editPlan(plan)}>Edit</button>
                        <button className="settings-secondary" type="button" disabled={busy} onClick={() => void changeStatus(plan, plan.status === "published" ? "draft" : "published")}>
                          {plan.status === "published" ? "Unpublish" : "Publish"}
                        </button>
                        <button className="settings-remove" type="button" disabled={busy} onClick={() => void changeStatus(plan, "archived")}>Archive</button>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="people-empty">
            <h3>No membership plans are configured.</h3>
            <p>Only owner-confirmed plan details will be shown here. No sample prices or benefits are added.</p>
          </div>
        )}
      </section>
    </>
  );
}
