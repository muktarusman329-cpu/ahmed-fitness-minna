import type { ReactNode } from "react";
import { Field } from "@/components/ui/Field";
import { Feedback } from "@/components/ui/Feedback";
import { Select } from "@/components/ui/Select";
import type { TrainingMemberOption } from "@/lib/training";

export function TrainingField({
  label,
  htmlFor,
  hint,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Field
      id={htmlFor}
      label={label}
      hint={hint}
      required={required}
      className={["training-field", className].filter(Boolean).join(" ")}
    >
      {children}
    </Field>
  );
}

export function TrainingMemberSelect({
  id,
  label,
  value,
  members,
  loading,
  disabled,
  onChange,
  required = true,
}: {
  id: string;
  label: string;
  value: string;
  members: TrainingMemberOption[];
  loading?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const empty = !loading && members.length === 0;
  const hint = loading
    ? "Loading your assigned members."
    : empty
      ? "No members are currently assigned to you."
      : undefined;

  return (
    <Field id={id} label={label} required={required} hint={hint} className="training-field">
      <Select
        id={id}
        hint={hint}
        value={value}
        disabled={disabled || loading || empty}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{loading ? "Loading members..." : "Select a member"}</option>
        {members.map((member) => (
          <option key={member.userId} value={member.userId}>
            {member.fullName}
            {member.memberNumber ? ` · ${member.memberNumber}` : ""}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function TrainingFormError({ message }: { message: string }) {
  return <Feedback tone="error">{message}</Feedback>;
}

export function TrainingFormNotice({ children }: { children: ReactNode }) {
  return <Feedback tone="info">{children}</Feedback>;
}
