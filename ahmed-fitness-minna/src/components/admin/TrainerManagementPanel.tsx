"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { TrainerProfileInput } from "@/config/people-schema";
import type { TrainerDirectoryEntry } from "@/server/trainer-management";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { TextInput } from "@/components/ui/TextInput";

type AvailabilitySlot = TrainerProfileInput["availability"][number];
type Assignment = { userId: string; fullName: string; memberNumber: string; assignedAt?: string };
type Candidate = { userId: string; fullName: string; memberNumber: string };

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function TrainerProfileEditor({ trainer }: { trainer: TrainerDirectoryEntry }) {
  const router = useRouter();
  const { showToast } = useToast();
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
      showToast({ title: "Trainer photo uploaded", description: "Save the profile to apply it.", variant: "success" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The trainer photo could not be uploaded.";
      setPhotoError(message);
      showToast({ title: "Trainer photo could not be uploaded", description: message, variant: "error" });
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
      showToast({ title: "Trainer profile saved", variant: "success" });
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Trainer profile could not be saved.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Trainer profile could not be saved", description: message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="people-form" onSubmit={save}>
      <Field id="trainer-title" label="Professional title">
        <TextInput id="trainer-title" name="title" defaultValue={initial?.title ?? ""} maxLength={120} />
      </Field>
      <Field id="trainer-bio" label="Professional biography">
        <Textarea id="trainer-bio" name="bio" defaultValue={initial?.bio ?? ""} maxLength={1200} />
      </Field>
      <Field id="trainer-phone" label="Phone number">
        <TextInput id="trainer-phone" name="phone" type="tel" defaultValue={initial?.phone ?? ""} maxLength={32} />
      </Field>
      <Field
        id="trainer-qualifications"
        label="Qualifications"
        hint="Separate entries with commas"
      >
        <TextInput id="trainer-qualifications" name="qualifications" defaultValue={initial?.qualifications.join(", ") ?? ""} maxLength={1200} />
      </Field>
      <Field
        id="trainer-specialties"
        label="Specialties"
        hint="Separate entries with commas"
      >
        <TextInput id="trainer-specialties" name="specialties" defaultValue={initial?.specialties.join(", ") ?? ""} maxLength={800} />
      </Field>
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
        {photoError ? <Feedback tone="error">{photoError}</Feedback> : null}
      </div>
      <fieldset className="people-subfieldset">
        <legend>Availability</legend>
        <p className="people-hint">Add the weekly time slots when this trainer is available.</p>
        {availability.map((slot, index) => (
          <div className="people-availability-slot" key={`${index}-${slot.dayOfWeek}`}>
            <Field
              id={`trainer-slot-${index}-day`}
              label="Day"
            >
              <Select
                id={`trainer-slot-${index}-day`}
                value={slot.dayOfWeek}
                onChange={(event) => updateSlot(index, { dayOfWeek: Number(event.target.value) })}
              >
                {days.map((day, dayIndex) => <option value={dayIndex} key={day}>{day}</option>)}
              </Select>
            </Field>
            <Field
              id={`trainer-slot-${index}-start`}
              label="Start"
              required
            >
              <TextInput id={`trainer-slot-${index}-start`} type="time" value={slot.start} onChange={(event) => updateSlot(index, { start: event.target.value })} required />
            </Field>
            <Field
              id={`trainer-slot-${index}-end`}
              label="End"
              required
            >
              <TextInput id={`trainer-slot-${index}-end`} type="time" value={slot.end} onChange={(event) => updateSlot(index, { end: event.target.value })} required />
            </Field>
            <Button variant="danger" type="button" onClick={() => setAvailability((current) => current.filter((_, slotIndex) => slotIndex !== index))}>
              Remove slot
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          type="button"
          onClick={() => setAvailability((current) => [...current, { dayOfWeek: 1, start: "09:00", end: "17:00" }])}
        >
          Add availability slot
        </Button>
      </fieldset>
      <label className="people-check">
        <input type="checkbox" name="active" defaultChecked={initial?.active ?? true} />
        <span>Trainer profile active</span>
      </label>
      <Button type="submit" loading={busy}>
        {initial ? "Save trainer profile" : "Create trainer profile"}
      </Button>
      {message ? (
        <Feedback tone={failed ? "error" : "info"}>{message}</Feedback>
      ) : null}
    </form>
  );
}

function TrainerAssignmentEditor({ trainer }: { trainer: TrainerDirectoryEntry }) {
  const { showToast } = useToast();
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
      showToast({ title: "Member assigned", description: "The trainer can now view this member.", variant: "success" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Member assignment failed.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Member could not be assigned", description: message, variant: "error" });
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
      showToast({ title: "Member assignment removed", variant: "success" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Assignment removal failed.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Assignment could not be removed", description: message, variant: "error" });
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
          <Field id="trainer-member-search" label="Find unassigned members">
            <TextInput id="trainer-member-search" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} />
          </Field>
          <Button variant="secondary" type="submit" loading={busy}>Search members</Button>
        </form>
        <div className="people-assignment__add">
          <Field id="trainer-assign-member" label="Available member" className="people-field">
            <Select id="trainer-assign-member" value={selectedMember} onChange={(event) => setSelectedMember(event.target.value)}>
              <option value="">Select a member</option>
              {candidates.map((candidate) => (
                <option key={candidate.userId} value={candidate.userId}>
                  {candidate.fullName}{candidate.memberNumber ? ` · ${candidate.memberNumber}` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Button variant="secondary" type="button" onClick={addAssignment} disabled={busy || !selectedMember}>
            Assign member
          </Button>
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
                <Button variant="danger" type="button" disabled={busy} onClick={() => removeAssignment(entry.userId)}>
                  Remove
                </Button>
              </li>
            ))
          )}
        </ul>
        {message ? (
          <Feedback tone={failed ? "error" : "info"}>
            {message}
          </Feedback>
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
        <span className="people-count">
          {trainers.length} account{trainers.length === 1 ? "" : "s"}
        </span>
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
                {trainer.hasProfile
                  ? `${trainer.assignedMemberCount} assigned member${trainer.assignedMemberCount === 1 ? "" : "s"}`
                  : "Trainer profile not configured."}
              </p>
              {canManageProfiles ? (
                <details className="people-assignment admin-edit-disclosure">
                  <summary>{trainer.hasProfile ? "Edit trainer profile" : "Create trainer profile"}</summary>
                  <div className="people-assignment__content">
                    <TrainerProfileEditor trainer={trainer} />
                  </div>
                </details>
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
        <EmptyState
          variant="inset" size="compact"
          headingLevel={3}
          title="No trainer staff accounts are available."
          body="Invite an authenticated Trainer from the staff management page before creating a profile."
        />
      )}
    </section>
  );
}
