import type { ReactElement, SVGProps } from "react";

/**
 * The app's single icon vocabulary: one 24×24 grid, one stroke weight, round
 * caps and joins, `stroke="currentColor"` so an icon always matches its text.
 *
 * Nothing outside this file should hand-roll an `<svg>`. A surface that needs a
 * glyph nobody has drawn yet adds it here rather than copying a `<path>` into a
 * feature file; that is what keeps the nav rails, the CMS and the dashboards
 * from drifting into three different "clock" icons again. A surface that needs a
 * mark nobody has drawn adds it here, adds it to `ICON_REGISTRY`, and gets its
 * accessible name from the control beside it — DESIGN.md rule 8.
 */
export type IconProps = SVGProps<SVGSVGElement> & { size?: number | IconStep };

/** Semantic steps. `size` also takes a raw number, but only one on this scale. */
export const ICON_SIZES = {
  /** Trailing affordance inside a 14px chevron slot (CMS nav, external-link marks). */
  micro: 14,
  /** Beside `--step-small` copy: badges, status pills, dense table actions. */
  caption: 16,
  /** Inside a `.btn`, a metric chip or a compact toolbar control. */
  control: 18,
  /** Sidebar and topbar navigation, keyed off the 20px label rhythm. */
  nav: 20,
  /** Card headers, empty-state titles, list leading icons. */
  feature: 24,
  /** Empty states and the auth panels. */
  display: 32,
  /** Standalone marks with no adjacent label, e.g. the FAQ search fallback. */
  hero: 48,
} as const;

export type IconStep = keyof typeof ICON_SIZES;

function resolveSize(size: number | IconStep): number {
  return typeof size === "number" ? size : ICON_SIZES[size];
}

/**
 * Icons are decorative by default: every one in this app sits next to a text
 * label or inside an `aria-label`ed control, so the accessible name comes from
 * that and the glyph must not be announced twice. Pass `aria-hidden={false}`
 * (plus a label on the surrounding control) if an icon ever carries meaning
 * alone. `focusable="false"` stops IE/Edge legacy from tab-stopping on the SVG.
 */
function Svg({ size = "feature", path, children, ...props }: IconProps & { path?: string }) {
  const px = resolveSize(size);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {path ? <path d={path} /> : null}
      {children}
    </svg>
  );
}

/* ============================================================
   Navigation and direction
   ============================================================ */

export function MenuIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <line x1="4" x2="20" y1="6" y2="6" />
      <line x1="4" x2="20" y1="12" y2="12" />
      <line x1="4" x2="20" y1="18" y2="18" />
    </Svg>
  );
}

/** The canonical cross. `XIcon` is an alias, not a second drawing. */
export function CloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </Svg>
  );
}

export const XIcon = CloseIcon;

export function ChevronDownIcon(props: IconProps) {
  return <Svg path="m6 9 6 6 6-6" {...props} />;
}

export function ChevronUpIcon(props: IconProps) {
  return <Svg path="m18 15-6-6-6 6" {...props} />;
}

export function ChevronLeftIcon(props: IconProps) {
  return <Svg path="m15 18-6-6 6-6" {...props} />;
}

export function ChevronRightIcon(props: IconProps) {
  return <Svg path="m9 18 6-6-6-6" {...props} />;
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </Svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </Svg>
  );
}

export function ArrowUpIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 19V5" />
      <path d="m5 12 7-7 7 7" />
    </Svg>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 5v14" />
      <path d="m19 12-7 7-7-7" />
    </Svg>
  );
}

/** A column that can be ordered but has not been yet; pairs with the directional arrows in `Th`. */
export function ArrowUpDownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m21 16-4 4-4-4" />
      <path d="M17 20V4" />
      <path d="m3 8 4-4 4 4" />
      <path d="M7 4v16" />
    </Svg>
  );
}

/** "Leaves this page" — the live-site and outbound-link mark. */
export function ArrowUpRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7 17 17 7" />
      <path d="M9 7h8v8" />
    </Svg>
  );
}

export function MaximizeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" x2="14" y1="3" y2="10" />
      <line x1="3" x2="10" y1="21" y2="14" />
    </Svg>
  );
}

/* ============================================================
   Status and feedback
   ============================================================ */

export function CheckIcon(props: IconProps) {
  return <Svg path="M20 6 9 17l-5-5" {...props} />;
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </Svg>
  );
}

/** Circle-exclamation: the "this went wrong" marker. */
export function AlertIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </Svg>
  );
}

export function AlertTriangleIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </Svg>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </Svg>
  );
}

/**
 * The one tone→glyph mapping. `Feedback`, `useToast()` and every status panel
 * read from it so "error" never renders as a circle in one surface and a
 * triangle in another.
 */
export const STATUS_ICONS = {
  success: CheckIcon,
  error: AlertIcon,
  warning: AlertTriangleIcon,
  info: InfoIcon,
} as const;

export type StatusTone = keyof typeof STATUS_ICONS;

export function StatusIcon({ tone, ...props }: IconProps & { tone: StatusTone }) {
  const Icon = STATUS_ICONS[tone];
  return <Icon {...props} />;
}

export function SpinnerIcon(props: IconProps) {
  return <Svg path="M21 12a9 9 0 1 1-6.219-8.56" {...props} />;
}

/* ============================================================
   Workspace navigation
   ============================================================ */

/** Overview / dashboard: four equal panels. */
export function LayoutGridIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </Svg>
  );
}

/** The workspace switcher: a rail beside two content rows. */
export function LayoutPanelLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M8 4v16M3 9h5M3 14h5" />
    </Svg>
  );
}

export function PanelLeftCloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d="M16 9.5 13 12l3 2.5" />
    </Svg>
  );
}

export function PanelLeftOpenIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d="m13 9.5 3 2.5-3 2.5" />
    </Svg>
  );
}

/** Entrance / gate access. */
export function BuildingIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16" />
      <path d="M9 21v-5h6v5M8 7h.01M16 7h.01M8 11h.01M16 11h.01" />
    </Svg>
  );
}

export function LogOutIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
      <path d="M10 17l5-5-5-5M15 12H3" />
    </Svg>
  );
}

/* ============================================================
   Members, staff and access
   ============================================================ */

export function UserIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 21a7 7 0 0 1 14 0" />
    </Svg>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </Svg>
  );
}

/** Security, access and gate credentials. */
export function LockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2" />
    </Svg>
  );
}

export function ShieldCheckIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </Svg>
  );
}

/* ============================================================
   Attendance
   ============================================================ */

export function CalendarIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </Svg>
  );
}

/** A dated day with entries against it. */
export function CalendarCheckIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18M8 14h3M13 14h3M8 18h3" />
    </Svg>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </Svg>
  );
}

/** The member pass the gate reads. */
export function TicketIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 6v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-6Z" />
      <path d="M13 5v14M9 9h.01M9 15h.01" />
    </Svg>
  );
}

export function QrCodeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM19 14h2M19 18v3M14 21h2" />
    </Svg>
  );
}

/** Camera framing marks: "point the camera at the pass". */
export function ScanIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  );
}

/** Manual member-number entry. */
export function KeypadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 7h.01M12 7h.01M16 7h.01M8 12h.01M12 12h.01M16 12h.01M8 17h.01M12 17h.01M16 17h.01" />
    </Svg>
  );
}

/* ============================================================
   Money and membership
   ============================================================ */

/** Card payment, plan price, membership record. */
export function CreditCardIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20M6 15h4" />
    </Svg>
  );
}

export function DumbbellIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m6.5 6.5 11 11" />
      <path d="m21 21-1-1" />
      <path d="m3 3 1 1" />
      <path d="m18 22 4-4" />
      <path d="m2 6 4-4" />
      <path d="m3 10 7-7" />
      <path d="m14 21 7-7" />
    </Svg>
  );
}

export function HeartPulseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      <path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
    </Svg>
  );
}

/* ============================================================
   Content and analytics
   ============================================================ */

/** A training or content plan the operator opens and edits. */
export function ClipboardListIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4h6v3H9zM9 11h6M9 15h4" />
    </Svg>
  );
}

/** A page, article or note document. */
export function DocumentIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 3h8l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
      <path d="M14 3v5h5M8 12h8M8 16h8" />
    </Svg>
  );
}

/** Saving a file to the visitor's device. */
export function DownloadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5M12 15V3" />
    </Svg>
  );
}

/** Sending the current page to a printer. */
export function PrinterIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 9V3h12v6" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <path d="M6 14h12v7H6z" />
    </Svg>
  );
}

/** A stored photo or picture, e.g. the control that opens an image picker. */
export function ImageIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="m21 16-5-5L5 21" />
    </Svg>
  );
}

/** Progress and trend series. */
export function ChartLineIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 19V5M4 19h16" />
      <path d="m8 15 3-4 3 2 4-6" />
      <path d="M18 7h-2.5M18 7v2.5" />
    </Svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="8" />
      <path d="M21 21l-4.35-4.35" />
    </Svg>
  );
}

export function MapPinIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </Svg>
  );
}

export function MailIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </Svg>
  );
}

export function PhoneIcon(props: IconProps) {
  return (
    <Svg path="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" {...props} />
  );
}

export function MessageIcon(props: IconProps) {
  return <Svg path="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" {...props} />;
}

export function SendIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m22 2-7 20-4-9-9-4Z" />
      <path d="M22 2 11 13" />
    </Svg>
  );
}

export function BellIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </Svg>
  );
}

/* ============================================================
   Settings, emphasis and media
   ============================================================ */

/** Business & website settings. */
export function SettingsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" />
    </Svg>
  );
}

export function PaletteIcon(props: IconProps) {  return (
    <Svg {...props}>
      <path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H12a2 2 0 0 1 0-4h5a4 4 0 0 0 4-4c0-3.3-4-6-9-6Z" />
      <circle cx="7.5" cy="10" r=".8" />
      <circle cx="9.5" cy="6.5" r=".8" />
      <circle cx="14" cy="6" r=".8" />
    </Svg>
  );
}

export function ShareIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
    </Svg>
  );
}

/** Site navigation editing: the ordered list with its jump arrow. */
export function NavigationIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 6h16M4 12h16M4 18h10" />
      <path d="m17 16 2 2-2 2" />
    </Svg>
  );
}

export function PlusIcon(props: IconProps) {
  return <Svg path="M12 5v14M5 12h14" {...props} />;
}

export function TrashIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 7h14M9 7V5h6v2M8 7l1 13h6l1-13M10 11v5M14 11v5" />
    </Svg>
  );
}

export function PlayIcon(props: IconProps) {
  return <Svg path="6 3 20 12 6 21Z" {...props} />;
}

export function PauseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="14" y="4" width="4" height="16" rx="1" />
      <rect x="6" y="4" width="4" height="16" rx="1" />
    </Svg>
  );
}

export function ZapIcon(props: IconProps) {
  return <Svg path="M13 2 3 14h8l-1 8 10-12h-8l1-8Z" {...props} />;
}

export function StarIcon(props: IconProps) {
  return <Svg path="m12 3 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 8.3l5-.7Z" {...props} />;
}

export function SparklesIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
      <path d="M5 3v4" />
      <path d="M19 17v4" />
      <path d="M3 5h4" />
      <path d="M17 19h4" />
    </Svg>
  );
}

/* ============================================================
   Social
   ============================================================ */

export function InstagramIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </Svg>
  );
}

export function FacebookIcon(props: IconProps) {
  return (
    <Svg
      path="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"
      {...props}
    />
  );
}

export function LinkedInIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4V8h4v2a4 4 0 0 1 2-2z" />
    </Svg>
  );
}

export function YouTubeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.5 17a24 24 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49 49 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24 24 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49 49 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
      <path d="m10 15 5-3-5-3z" />
    </Svg>
  );
}

export type IconComponent = (props: IconProps) => ReactElement;

/** Every exported glyph, for the gallery grid and the alignment tests. Aliases
 * (`XIcon`) and the internal `Svg` base are deliberately absent. */
export const ICON_REGISTRY: Record<string, IconComponent> = {
  alert: AlertIcon,
  "alert-triangle": AlertTriangleIcon,
  "arrow-left": ArrowLeftIcon,
  "arrow-right": ArrowRightIcon,
  "arrow-down": ArrowDownIcon,
  "arrow-up": ArrowUpIcon,
  "arrow-up-down": ArrowUpDownIcon,
  "arrow-up-right": ArrowUpRightIcon,
  bell: BellIcon,
  building: BuildingIcon,
  calendar: CalendarIcon,
  "calendar-check": CalendarCheckIcon,
  check: CheckIcon,
  "check-circle": CheckCircleIcon,
  "chevron-down": ChevronDownIcon,
  "chevron-left": ChevronLeftIcon,
  "chevron-right": ChevronRightIcon,
  "chevron-up": ChevronUpIcon,
  "clipboard-list": ClipboardListIcon,
  clock: ClockIcon,
  close: CloseIcon,
  "credit-card": CreditCardIcon,
  document: DocumentIcon,
  download: DownloadIcon,
  dumbbell: DumbbellIcon,
  facebook: FacebookIcon,
  "heart-pulse": HeartPulseIcon,
  image: ImageIcon,
  info: InfoIcon,
  instagram: InstagramIcon,
  keypad: KeypadIcon,
  "layout-grid": LayoutGridIcon,
  "layout-panel-left": LayoutPanelLeftIcon,
  linkedin: LinkedInIcon,
  "log-out": LogOutIcon,
  lock: LockIcon,
  mail: MailIcon,
  maximize: MaximizeIcon,
  menu: MenuIcon,
  message: MessageIcon,
  "panel-left-close": PanelLeftCloseIcon,
  "panel-left-open": PanelLeftOpenIcon,
  palette: PaletteIcon,
  pause: PauseIcon,
  phone: PhoneIcon,
  play: PlayIcon,
  plus: PlusIcon,
  printer: PrinterIcon,
  "qr-code": QrCodeIcon,
  scan: ScanIcon,
  "shield-check": ShieldCheckIcon,
  settings: SettingsIcon,
  share: ShareIcon,
  sparkles: SparklesIcon,
  spinner: SpinnerIcon,
  star: StarIcon,
  ticket: TicketIcon,
  trash: TrashIcon,
  "chart-line": ChartLineIcon,
  user: UserIcon,
  users: UsersIcon,
  zap: ZapIcon,
  youtube: YouTubeIcon,
};
