"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MemberProfileView } from "@/server/member-management";

type Props = {
  member: MemberProfileView;
  endpoint: string;
  showPrivateFields: boolean;
  heading?: string;
};

function fieldValue(value: string | null | undefined): string {
  return value ?? "";
}

export function MemberProfileForm({
  member,
  endpoint,
  showPrivateFields,
  heading = "Profile information",
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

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
      payload.profilePhotoPath = String(formData.get("profilePhotoPath") ?? "");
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
          <label className="people-field">
            <span>Profile image path <small>Optional</small></span>
            <input
              className="auth-input"
              name="profilePhotoPath"
              defaultValue={fieldValue(member.profilePhotoPath)}
              placeholder="/images/..."
              maxLength={300}
            />
            <small>Only enter an image path that has been explicitly provided and approved.</small>
          </label>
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
