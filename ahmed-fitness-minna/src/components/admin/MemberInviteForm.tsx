"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Feedback } from "@/components/ui/Feedback";
import { Field } from "@/components/ui/Field";
import { TextInput } from "@/components/ui/TextInput";

export function MemberInviteForm() {
  const router = useRouter();
  const { showToast } = useToast();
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
      const successMessage = memberNumber ? `Invitation sent. Member number: ${memberNumber}` : "Invitation sent.";
      setMessage(successMessage);
      showToast({ title: "Member invitation sent", description: memberNumber ? `Member number: ${memberNumber}` : undefined, variant: "success" });
      form.reset();
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Member invitation could not be sent.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Member invitation could not be sent", description: message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="people-form people-form--compact" onSubmit={submit}>
      <Field id="member-invite-name" label="Full name" required>
        <TextInput id="member-invite-name" name="fullName" minLength={2} maxLength={80} required />
      </Field>
      <Field id="member-invite-email" label="Email address" required>
        <TextInput id="member-invite-email" name="email" type="email" maxLength={254} required />
      </Field>
      <Field
        id="member-invite-phone"
        label="Phone number"
        optional
      >
        <TextInput id="member-invite-phone" name="phone" type="tel" maxLength={32} />
      </Field>
      <p className="people-hint">
        The member receives an email to verify the account and set a password. No membership is created.
      </p>
      <Button type="submit" loading={busy}>Invite member</Button>
      {message ? (
        <Feedback tone={failed ? "error" : "info"}>
          {message}
        </Feedback>
      ) : null}
    </form>
  );
}
