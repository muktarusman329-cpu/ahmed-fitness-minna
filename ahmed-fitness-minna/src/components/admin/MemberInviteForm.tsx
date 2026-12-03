"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function MemberInviteForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setBusy(true);
    setMessage("");
    setFailed(false);

    try {
      const response = await fetch("/api/admin/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(formData.get("fullName") ?? ""),
          email: String(formData.get("email") ?? ""),
          profile: {
            fullName: String(formData.get("fullName") ?? ""),
            phone: String(formData.get("phone") ?? ""),
            dateOfBirth: "",
            address: "",
            emergencyContact: { name: "", relationship: "", phone: "" },
            profilePhotoPath: "",
          },
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" &&
          result !== null &&
          "message" in result &&
          typeof result.message === "string"
            ? result.message
            : "Member invitation could not be sent.";
        throw new Error(errorMessage);
      }

      const memberNumber =
        typeof result === "object" &&
        result !== null &&
        "member" in result &&
        typeof result.member === "object" &&
        result.member !== null &&
        "memberNumber" in result.member &&
        typeof result.member.memberNumber === "string"
          ? result.member.memberNumber
          : "";
      setMessage(memberNumber ? `Invitation sent. Member number: ${memberNumber}` : "Invitation sent.");
      form.reset();
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Member invitation could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="people-form people-form--compact" onSubmit={submit}>
      <label className="people-field">
        <span>Full name</span>
        <input className="auth-input" name="fullName" minLength={2} maxLength={80} required />
      </label>
      <label className="people-field">
        <span>Email address</span>
        <input className="auth-input" name="email" type="email" maxLength={254} required />
      </label>
      <label className="people-field">
        <span>Phone number <small>Optional</small></span>
        <input className="auth-input" name="phone" type="tel" maxLength={32} />
      </label>
      <p className="people-hint">
        The member receives an email to verify the account and set a password. No membership is created.
      </p>
      <button className="settings-save" type="submit" disabled={busy}>
        {busy ? "Sending invitation…" : "Invite member"}
      </button>
      {message ? (
        <p className={failed ? "settings-feedback settings-feedback--error" : "settings-feedback"} role="status">
          {message}
        </p>
      ) : null}
    </form>
  );
}
