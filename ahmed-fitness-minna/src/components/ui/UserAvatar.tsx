import { avatarInitials, safeAvatarImage } from "@/lib/avatar";

type Props = {
  name: string;
  image?: string | null;
  className?: string;
  altText?: string;
  /** Self-sufficient sizing; omit where the surface already sets the dimensions. */
  size?: "sm" | "md" | "lg";
};

export function UserAvatar({ name, image, className, altText, size }: Props) {
  const src = safeAvatarImage(image);
  const classes = ["user-avatar", size ? `user-avatar--${size}` : null, className]
    .filter(Boolean)
    .join(" ");

  if (src) {
    return (
      <span className={classes} aria-hidden={altText ? undefined : true}>
        {/* Private avatar routes authenticate with the session cookie, which
            the Next image optimizer cannot forward. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={altText ?? ""} loading="lazy" decoding="async" />
      </span>
    );
  }

  return (
    <span className={classes} aria-hidden="true">
      {avatarInitials(name)}
    </span>
  );
}
