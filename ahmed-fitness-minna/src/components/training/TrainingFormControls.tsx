import type { ReactNode } from "react";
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
    <div className={`training-field${className ? ` ${className}` : ""}`}>
      <label htmlFor={htmlFor}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {children}
      {hint ? <p className="training-field__hint">{hint}</p> : null}
    </div>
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
  return (
    <TrainingField
      label={label}
      htmlFor={id}
      required={required}
      hint={
        loading
          ? "Loading your assigned members."
          : empty
            ? "No members are currently assigned to you."
            : undefined
      }
    >
      <select
        id={id}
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
      </select>
    </TrainingField>
  );
}

export function TrainingFormError({ message }: { message: string }) {
  return (
    <p className="training-form__error" role="alert">
      {message}
    </p>
  );
}

export function TrainingFormNotice({ children }: { children: ReactNode }) {
  return <div className="training-form__notice">{children}</div>;
}
