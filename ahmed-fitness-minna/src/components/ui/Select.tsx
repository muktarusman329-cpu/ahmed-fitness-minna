import type { ComponentPropsWithRef, ReactNode } from "react";
import { fieldDescribedBy } from "@/components/ui/Field";

export type SelectProps = Omit<ComponentPropsWithRef<"select">, "id"> & {
  id: string;
  error?: ReactNode;
  hint?: ReactNode;
  describedBy?: string;
};

export function Select({ id, error, hint, describedBy, className, children, ...rest }: SelectProps) {
  return (
    <select
      id={id}
      className={["ui-control", className].filter(Boolean).join(" ")}
      aria-invalid={error ? true : undefined}
      aria-describedby={fieldDescribedBy(id, { error, hint, describedBy })}
      {...rest}
    >
      {children}
    </select>
  );
}
