import {
  ClockIcon,
  DumbbellIcon,
  HeartPulseIcon,
  MapPinIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
  type IconComponent,
} from "@/components/ui/Icons";
import type { FeatureIconName } from "@/config/schema";

const icons: Record<FeatureIconName, IconComponent> = {
  dumbbell: DumbbellIcon,
  users: UsersIcon,
  "heart-pulse": HeartPulseIcon,
  "shield-check": ShieldCheckIcon,
  clock: ClockIcon,
  "map-pin": MapPinIcon,
  sparkles: SparklesIcon,
};

export function FeatureIcon({ name, size = 22 }: { name: FeatureIconName; size?: number }) {
  const Icon = icons[name];
  return <Icon size={size} aria-hidden="true" strokeWidth={1.8} />;
}
