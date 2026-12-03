import type { ReactNode } from "react";
import type { SettingsIconName } from "@/config/website-settings-pages";

const paths: Record<SettingsIconName, ReactNode> = {
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  identity: (
    <>
      <path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16" />
      <path d="M9 21v-5h6v5M8 7h.01M16 7h.01M8 11h.01M16 11h.01" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H12a2 2 0 0 1 0-4h5a4 4 0 0 0 4-4c0-3.3-4-6-9-6Z" />
      <circle cx="7.5" cy="10" r=".8" />
      <circle cx="9.5" cy="6.5" r=".8" />
      <circle cx="14" cy="6" r=".8" />
    </>
  ),
  layout: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M9 20V9" />
    </>
  ),
  contact: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h2.2a1.5 1.5 0 0 1 1.45 1.1l.8 3a1.5 1.5 0 0 1-.55 1.6l-1.3.95a12 12 0 0 0 5.25 5.25l.95-1.3a1.5 1.5 0 0 1 1.6-.55l3 .8A1.5 1.5 0 0 1 21 15.3v2.2A2.5 2.5 0 0 1 18.5 20C10.5 20 4 13.5 4 5.5Z" />
    </>
  ),
  share: (
    <>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.4 15.4 4.6 4.6" />
    </>
  ),
  navigation: (
    <>
      <path d="M4 6h16M4 12h16M4 18h10" />
      <path d="m17 16 2 2-2 2" />
    </>
  ),
  document: (
    <>
      <path d="M6 3h8l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
      <path d="M14 3v5h5M8 12h8M8 16h8" />
    </>
  ),
};

export function SettingsGlyph({
  name,
  size = 19,
}: {
  name: SettingsIconName;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
