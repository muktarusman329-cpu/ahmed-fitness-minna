import type { ButtonHTMLAttributes, ReactNode } from "react";
import { SpinnerIcon } from "@/components/ui/Icons";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "@/components/ui/button-classes";

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  /** Leading icon. Decorative unless `aria-label` names the action. */
  icon?: ReactNode;
  /** Trailing icon, e.g. an arrow on a "next" action. */
  iconRight?: ReactNode;
};

export function Button({
  children,
  variant = "primary",
  size = "default",
  fullWidth = false,
  loading = false,
  disabled,
  icon,
  iconRight,
  className,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, fullWidth, className })}
      disabled={disabled || loading}
      aria-busy={loading ? true : undefined}
      {...rest}
    >
      {loading ? <SpinnerIcon size="control" className="spin" aria-hidden="true" /> : icon}
      {children}
      {iconRight}
    </button>
  );
}
