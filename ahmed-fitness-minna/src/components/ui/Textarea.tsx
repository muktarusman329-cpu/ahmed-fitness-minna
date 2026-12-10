import type { ComponentPropsWithRef, ReactNode } from "react";
import { fieldDescribedBy } from "@/components/ui/Field";

export type TextareaProps = Omit<ComponentPropsWithRef<"textarea">, "id"> & {
  id: string;
  error?: ReactNode;
  hint?: ReactNode;
  describedBy?: string;
};

export function Textarea({ id, error, hint, describedBy, className, rows = 4, ...rest }: TextareaProps) {
  return (
    <textarea
      id={id}
      rows={rows}
      className={["ui-control", className].filter(Boolean).join(" ")}
      aria-invalid={error ? true : undefined}
      aria-describedby={fieldDescribedBy(id, { error, hint, describedBy })}
      {...rest}
    />
  );
}
