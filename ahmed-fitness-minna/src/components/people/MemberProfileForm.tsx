"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MemberProfileView } from "@/server/member-management";

type Props = {
  member: MemberProfileView;
  endpoint: string;
  showPrivateFields: boolean;
  allowPhotoUpload?: boolean;
  heading?: string;
};

function fieldValue(value: string | null | undefined): string {
  return value ?? "";
}

export function MemberProfileForm({
  member,
  endpoint,
  showPrivateFields,
  allowPhotoUpload = true,
  heading = "Profile information",
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [photoPath, setPhotoPath] = useState(fieldValue(member.profilePhotoPath));
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState("");

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoUploading(true);
    setPhotoError("");
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("purpose", "member-profile");
      body.set("entityId", member.userId);
      body.set("field", "profilePhotoPath");
      const response = await fetch("/api/storage/images", { method: "POST", body });
      const result = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string; asset?: { src?: string } }
        | null;
      if (!response.ok || !result?.ok || !result.asset?.src) {
        throw new Error(result?.message || "The profile photo could not be uploaded.");
      }
      setPhotoPath(result.asset.src);
      setMessage("Photo uploaded. Save the profile to apply it.");
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "The profile photo could not be uploaded.");
    } finally {
      setPhotoUploading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    setFailed(false);

    const payload: Record<string, unknown> = {
      fullName: String(formData.get("fullName") ?? ""),
    };
    if (showPrivateFields) {
      payload.phone = String(formData.get("phone") ?? "");
      payload.dateOfBirth = String(formData.get("dateOfBirth") ?? "");
      payload.address = String(formData.get("address") ?? "");
      if (allowPhotoUpload) {
        payload.profilePhotoPath = String(formData.get("profilePhotoPath") ?? "");
      }
      payload.emergencyContact = {
        name: String(formData.get("emergencyName") ?? ""),
        relationship: String(formData.get("emergencyRelationship") ?? ""),
        phone: String(formData.get("emergencyPhone") ?? ""),
      };
    }

    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" &&
          result !== null &&
          "message" in result &&
          typeof result.message === "string"
            ? result.message
            : "Profile could not be saved.";
        throw new Error(errorMessage);
      }
      setMessage("Profile saved.");
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Profile could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="people-form" onSubmit={submit}>
      <h3>{heading}</h3>
      <p className="people-hint">
        Member number <strong>{member.memberNumber ?? "Assigning…"}</strong>
      </p>
      {member.email ? (
        <p className="people-hint">
          Account email <strong>{member.email}</strong>
        </p>
      ) : null}
      <label className="people-field">
        <span>Full name</span>
        <input
          className="auth-input"
          name="fullName"
          defaultValue={member.fullName}
          minLength={2}
          maxLength={100}
          required
        />
      </label>
      {showPrivateFields ? (
        <>
          <label className="people-field">
            <span>Phone number</span>
            <input
              className="auth-input"
              name="phone"
              type="tel"
              defaultValue={fieldValue(member.phone)}
              maxLength={32}
            />
          </label>
          <label className="people-field">
            <span>Date of birth <small>Optional</small></span>
            <input
              className="auth-input"
              name="dateOfBirth"
              type="date"
              defaultValue={fieldValue(member.dateOfBirth)}
            />
          </label>
          <label className="people-field">
            <span>Address <small>Optional</small></span>
            <textarea
              className="auth-input settings-textarea"
              name="address"
              defaultValue={fieldValue(member.address)}
              maxLength={500}
            />
          </label>
          <fieldset className="people-subfieldset">
            <legend>Emergency contact <small>Optional</small></legend>
            <label className="people-field">
              <span>Name</span>
              <input
                className="auth-input"
                name="emergencyName"
                defaultValue={member.emergencyContact?.name ?? ""}
                maxLength={120}
              />
            </label>
            <label className="people-field">
              <span>Relationship</span>
              <input
                className="auth-input"
                name="emergencyRelationship"
                defaultValue={member.emergencyContact?.relationship ?? ""}
                maxLength={120}
              />
            </label>
            <label className="people-field">
              <span>Phone number</span>
              <input
                className="auth-input"
                name="emergencyPhone"
                type="tel"
                defaultValue={member.emergencyContact?.phone ?? ""}
                maxLength={32}
              />
            </label>
          </fieldset>
          {allowPhotoUpload ? (
            <div className="people-field">
              <span>Profile photo <small>Private</small></span>
              {photoPath ? (
                // The private view route authenticates with the session cookie,
                // which the Next image optimizer cannot forward.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoPath}
                  alt="Member profile photo preview"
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
              <small>
                Photos are private: only you and authorised administrators can view them.
              </small>
              {photoError ? <small role="alert">{photoError}</small> : null}
            </div>
          ) : null}
        </>
      ) : (
        <p className="people-hint">
          Additional contact and personal details are hidden without the private-profile permission.
        </p>
      )}
      <button className="settings-save" type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save profile"}
      </button>
      {message ? (
        <p className={failed ? "settings-feedback settings-feedback--error" : "settings-feedback"} role="status">
          {message}
        </p>
      ) : null}
    </form>
  );
}
