import {
  BuildingIcon,
  LayoutGridIcon,
  LayoutPanelLeftIcon,
  DocumentIcon,
  NavigationIcon,
  PaletteIcon,
  PhoneIcon,
  SearchIcon,
  ShareIcon,
  type IconStep,
} from "@/components/ui/Icons";
import type { SettingsIconName } from "@/config/website-settings-pages";

/**
 * CMS section markers. The drawings live in `ui/Icons`; this file only maps the
 * settings-page names onto them, so a new CMS section cannot invent a fourth
 * "search" circle.
 */
const SETTINGS_ICONS = {
  overview: LayoutGridIcon,
  identity: BuildingIcon,
  palette: PaletteIcon,
  layout: LayoutPanelLeftIcon,
  contact: PhoneIcon,
  share: ShareIcon,
  search: SearchIcon,
  navigation: NavigationIcon,
  document: DocumentIcon,
} as const;

export function SettingsGlyph({
  name,
  size = "control",
}: {
  name: SettingsIconName;
  size?: number | IconStep;
}) {
  const Icon = SETTINGS_ICONS[name];
  return <Icon size={size} />;
}
