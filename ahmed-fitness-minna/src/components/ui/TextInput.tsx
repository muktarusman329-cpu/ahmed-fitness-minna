import type { ComponentPropsWithRef, ReactNode } from "react";
import { fieldDescribedBy } from "@/components/ui/Field";

export type TextInputProps = Omit<ComponentPropsWithRef<"input">, "id"> & {
  id: string;
  error?: ReactNode;
  hint?: ReactNode;
  /** Extra ids to announce alongside the hint and error, e.g. a format description. */
  describedBy?: string;
};

export function TextInput({ id, error, hint, describedBy, className, type = "text", ...rest }: TextInputProps) {
  return (
    <input
      id={id}
      type={type}
      className={["ui-control", className].filter(Boolean).join(" ")}
      aria-invalid={error ? true : undefined}
      aria-describedby={fieldDescribedBy(id, { error, hint, describedBy })}
      {...rest}
    />
  );
}
