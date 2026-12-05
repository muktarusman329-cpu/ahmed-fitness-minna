import type { RoleWorkspaceNavItem } from "@/components/workspace/RoleWorkspaceShell";

export const TRAINER_NAV: readonly RoleWorkspaceNavItem[] = [
  { href: "/trainer", label: "Overview", icon: "overview" },
  { href: "/trainer/members", label: "Assigned members", icon: "members" },
  { href: "/trainer/training/plans", label: "Workout plans", icon: "plans" },
  { href: "/trainer/training/schedule", label: "Schedule", icon: "schedule" },
  { href: "/trainer/training/progress", label: "Progress", icon: "progress" },
  { href: "/trainer/profile", label: "My profile", icon: "profile" },
];
