import { isMemberPhotoReference } from "@/config/storage";

export function avatarInitials(name: string, maxParts = 2): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, maxParts)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function safeAvatarImage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return isMemberPhotoReference(trimmed) ? trimmed : null;
}
