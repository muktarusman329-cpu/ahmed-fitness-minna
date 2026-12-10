export type ButtonVariant = "primary" | "secondary" | "ghost" | "accent" | "danger" | "link";
export type ButtonSize = "default" | "large" | "compact" | "icon";

const SIZE_CLASSES: Record<Exclude<ButtonSize, "default">, string> = {
  large: "btn--large",
  compact: "btn--compact",
  icon: "btn--icon",
};

/** Single class builder shared by Button and ButtonLink so actions and links cannot drift. */
export function buttonClasses(options: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}): string {
  const { variant = "primary", size = "default", fullWidth = false, className } = options;
  return [
    "btn",
    `btn--${variant}`,
    size === "default" ? null : SIZE_CLASSES[size],
    fullWidth ? "btn--full" : null,
    className,
  ]
    .filter(Boolean)
    .join(" ");
}
