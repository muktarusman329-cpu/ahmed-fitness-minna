"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { TrainerProfileInput } from "@/config/people-schema";
import type { TrainerDirectoryEntry } from "@/server/trainer-management";

type AvailabilitySlot = TrainerProfileInput["availability"][number];
type Assignment = { userId: string; fullName: string; memberNumber: string; assignedAt?: string };
type Candidate = { userId: string; fullName: string; memberNumber: string };

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function TrainerProfileEditor({ trainer }: { trainer: TrainerDirectoryEntry }) {
  const router = useRouter();
  const initial = trainer.profile;
  const [availability, setAvailability] = useState<AvailabilitySlot[]>(initial?.availability ?? []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [photoPath, setPhotoPath] = useState(initial?.profilePhotoPath ?? "");
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState("");

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoUploading(true);
    setPhotoError("");
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("purpose", "trainer-profile");
      body.set("entityId", trainer.userId);
      body.set("field", "profilePhotoPath");
      const response = await fetch("/api/storage/images", { method: "POST", body });
      const result = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string; asset?: { src?: string } }
        | null;
      if (!response.ok || !result?.ok || !result.asset?.src) {
        throw new Error(result?.message || "The trainer photo could not be uploaded.");
      }
      setPhotoPath(result.asset.src);
      setMessage("Photo uploaded. Save the profile to apply it.");
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "The trainer photo could not be uploaded.");
    } finally {
      setPhotoUploading(false);
    }
  }

  function updateSlot(index: number, patch: Partial<AvailabilitySlot>) {
    setAvailability((current) =>
      current.map((slot, slotIndex) => slotIndex === index ? { ...slot, ...patch } : slot),
    );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const payload = {
      title: String(formData.get("title") ?? ""),
      bio: String(formData.get("bio") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      qualifications: String(formData.get("qualifications") ?? "")
        .split(",").map((value) => value.trim()).filter(Boolean),
      specialties: String(formData.get("specialties") ?? "")
        .split(",").map((value) => value.trim()).filter(Boolean),
      availability,
      profilePhotoPath: String(formData.get("profilePhotoPath") ?? ""),
      active: formData.get("active") === "on",
    };
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(
        initial
          ? `/api/admin/trainers/${encodeURIComponent(trainer.userId)}`
          : "/api/admin/trainers",
        {
          method: initial ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            initial ? payload : { trainerUserId: trainer.userId, profile: payload },
          ),
        },
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" &&
          result !== null &&
          "message" in result &&
          typeof result.message === "string"
            ? result.message
            : "Trainer profile could not be saved.";
        throw new Error(errorMessage);
      }
      setMessage("Trainer profile saved.");
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Trainer profile could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="people-form" onSubmit={save}>
      <label className="people-field">
        <span>Professional title</span>
        <input className="auth-input" name="title" defaultValue={initial?.title ?? ""} maxLength={120} />
      </label>
      <label className="people-field">
        <span>Professional biography</span>
        <textarea className="auth-input settings-textarea" name="bio" defaultValue={initial?.bio ?? ""} maxLength={1200} />
      </label>
      <label className="people-field">
        <span>Phone number</span>
        <input className="auth-input" name="phone" type="tel" defaultValue={initial?.phone ?? ""} maxLength={32} />
      </label>
      <label className="people-field">
        <span>Qualifications <small>Separate entries with commas</small></span>
        <input className="auth-input" name="qualifications" defaultValue={initial?.qualifications.join(", ") ?? ""} maxLength={1200} />
      </label>
      <label className="people-field">
        <span>Specialties <small>Separate entries with commas</small></span>
        <input className="auth-input" name="specialties" defaultValue={initial?.specialties.join(", ") ?? ""} maxLength={800} />
      </label>
      <div className="people-field">
        <span>Profile photo <small>Public</small></span>
        {photoPath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoPath}
            alt="Trainer profile photo preview"
            width={96}
            height={96}
            style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 8 }}
          />
        ) : null}
        <input type="hidden" name="profilePhotoPath" value={photoPath} readOnly />
        <label className="cms-link-button">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            disabled={photoUploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void uploadPhoto(file);
            }}
          />
          {photoUploading ? "Uploading…" : photoPath ? "Replace photo" : "Upload photo"}
        </label>
        <small>Trainer photos are public marketing imagery.</small>
        {photoError ? <small role="alert">{photoError}</small> : null}
      </div>
      <fieldset className="people-subfieldset">
        <legend>Availability</legend>
        <p className="people-hint">Add the weekly time slots when this trainer is available.</p>
        {availability.map((slot, index) => (
          <div className="people-availability-slot" key={`${index}-${slot.dayOfWeek}`}>
            <label className="people-field">
              <span>Day</span>
              <select
                className="auth-input"
                value={slot.dayOfWeek}
                onChange={(event) => updateSlot(index, { dayOfWeek: Number(event.target.value) })}
              >
                {days.map((day, dayIndex) => <option value={dayIndex} key={day}>{day}</option>)}
              </select>
            </label>
            <label className="people-field">
              <span>Start</span>
              <input className="auth-input" type="time" value={slot.start} onChange={(event) => updateSlot(index, { start: event.target.value })} required />
            </label>
            <label className="people-field">
              <span>End</span>
              <input className="auth-input" type="time" value={slot.end} onChange={(event) => updateSlot(index, { end: event.target.value })} required />
            </label>
            <button className="settings-remove" type="button" onClick={() => setAvailability((current) => current.filter((_, slotIndex) => slotIndex !== index))}>
              Remove slot
            </button>
          </div>
        ))}
        <button
          className="settings-secondary"
          type="button"
          onClick={() => setAvailability((current) => [...current, { dayOfWeek: 1, start: "09:00", end: "17:00" }])}
        >
          Add availability slot
        </button>
      </fieldset>
      <label className="people-check">
        <input type="checkbox" name="active" defaultChecked={initial?.active ?? true} />
        <span>Trainer profile active</span>
      </label>
      <button className="settings-save" type="submit" disabled={busy}>
        {busy ? "Saving…" : initial ? "Save trainer profile" : "Create trainer profile"}
      </button>
      {message ? (
        <p className={failed ? "settings-feedback settings-feedback--error" : "settings-feedback"} role="status">{message}</p>
      ) : null}
    </form>
  );
}

function TrainerAssignmentEditor({ trainer }: { trainer: TrainerDirectoryEntry }) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedMember, setSelectedMember] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function load(searchTerm = search) {
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(
        `/api/admin/trainers/${encodeURIComponent(trainer.userId)}/assignments?q=${encodeURIComponent(searchTerm)}`,
      );
      const result: unknown = await response.json();
      if (!response.ok || typeof result !== "object" || result === null || !("assignments" in result) || !("candidates" in result)) {
        throw new Error("Trainer assignments could not be loaded.");
      }
      setAssignments(result.assignments as Assignment[]);
      setCandidates(result.candidates as Candidate[]);
      setSelectedMember("");
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Trainer assignments could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  async function addAssignment() {
    if (!selectedMember) return;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(`/api/admin/trainers/${encodeURIComponent(trainer.userId)}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberUserId: selectedMember }),
      });
      if (!response.ok) throw new Error("Member could not be assigned to this trainer.");
      await load();
      setMessage("Member assigned.");
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Member assignment failed.");
    } finally {
      setBusy(false);
    }
  }

  async function removeAssignment(memberUserId: string) {
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(
        `/api/admin/trainers/${encodeURIComponent(trainer.userId)}/assignments/${encodeURIComponent(memberUserId)}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error("Member assignment could not be removed.");
      await load();
      setMessage("Member removed from this trainer.");
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Assignment removal failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="people-assignment">
      <summary onClick={(event) => {
        if (!event.currentTarget.parentElement?.hasAttribute("open")) void load("");
      }}>
        Manage assigned members
      </summary>
      <div className="people-assignment__content">
        <form className="people-search people-search--compact" onSubmit={(event) => { event.preventDefault(); void load(); }}>
          <label className="people-field">
            <span>Find unassigned members</span>
            <input className="auth-input" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <button className="settings-secondary" type="submit" disabled={busy}>Search members</button>
        </form>
        <div className="people-assignment__add">
          <label className="people-field">
            <span>Available member</span>
            <select className="auth-input" value={selectedMember} onChange={(event) => setSelectedMember(event.target.value)}>
              <option value="">Select a member</option>
              {candidates.map((candidate) => (
                <option key={candidate.userId} value={candidate.userId}>
                  {candidate.fullName}{candidate.memberNumber ? ` · ${candidate.memberNumber}` : ""}
                </option>
              ))}
            </select>
          </label>
          <button className="settings-secondary" type="button" onClick={addAssignment} disabled={busy || !selectedMember}>
            Assign member
          </button>
        </div>
        {!busy && !failed && candidates.length === 0 ? (
          <p className="people-hint">No unassigned members match that search.</p>
        ) : null}
        <ul className="people-assignment-list">
          {assignments.length === 0 ? (
            busy ? null : <li className="people-hint">No members are assigned to this trainer yet.</li>
          ) : (
            assignments.map((entry) => (
              <li key={entry.userId}>
                <span><strong>{entry.fullName}</strong>{entry.memberNumber ? ` · ${entry.memberNumber}` : ""}</span>
                <button className="settings-remove" type="button" disabled={busy} onClick={() => removeAssignment(entry.userId)}>
                  Remove
                </button>
              </li>
            ))
          )}
        </ul>
        {message ? (
          <p className={failed ? "people-hint settings-feedback--error" : "people-hint"} role={failed ? "alert" : "status"}>
            {message}
          </p>
        ) : null}
        {busy ? <p className="people-hint" role="status">Updating assignments…</p> : null}
      </div>
    </details>
  );
}

export function TrainerManagementPanel({
  trainers,
  canManageAssignments,
  canManageProfiles,
}: {
  trainers: TrainerDirectoryEntry[];
  canManageAssignments: boolean;
  canManageProfiles: boolean;
}) {
  return (
    <section className="people-card">
      <div className="admin-overview__heading">
        <div>
          <p className="dashboard-empty__index">TRAINER RECORDS</p>
          <h2>Trainer profiles</h2>
        </div>
        <span className="people-count">{trainers.length} accounts</span>
      </div>
      {trainers.length ? (
        <div className="people-staff-list">
          {trainers.map((trainer) => (
            <article className="people-staff-card" key={trainer.userId}>
              <div className="people-staff-card__heading">
                <div>
                  <h3>{trainer.name}</h3>
                  <p>{trainer.email}</p>
                </div>
                <span className={`people-status people-status--${trainer.accountStatus}`}>
                  {trainer.accountStatus === "unverified" ? "Verification pending" : trainer.accountStatus === "suspended" ? "Suspended" : "Active"}
                </span>
              </div>
              <p className="people-hint">
                {trainer.hasProfile ? `${trainer.assignedMemberCount} assigned members` : "Trainer profile not configured."}
              </p>
              {canManageProfiles ? (
                <TrainerProfileEditor trainer={trainer} />
              ) : trainer.profile ? (
                <div className="people-profile-summary">
                  <h4>{trainer.profile.title || "Trainer profile"}</h4>
                  {trainer.profile.bio ? <p>{trainer.profile.bio}</p> : null}
                  {trainer.profile.specialties.length ? <p><strong>Specialties:</strong> {trainer.profile.specialties.join(", ")}</p> : null}
                  {trainer.profile.qualifications.length ? <p><strong>Qualifications:</strong> {trainer.profile.qualifications.join(", ")}</p> : null}
                  <p>{trainer.profile.availability.length} availability slots configured</p>
                </div>
              ) : (
                <p className="people-hint">Trainer profile editing is not enabled for your account.</p>
              )}
              {canManageAssignments && trainer.hasProfile && trainer.profile?.active ? (
                <TrainerAssignmentEditor trainer={trainer} />
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <div className="people-empty">
          <h3>No trainer staff accounts are available.</h3>
          <p>Invite an authenticated Trainer from the staff management page before creating a profile.</p>
        </div>
      )}
    </section>
  );
}
