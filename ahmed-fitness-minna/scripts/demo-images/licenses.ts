// Licences that allow commercial use and modification without a ShareAlike
// obligation. NonCommercial, NoDerivatives, ShareAlike and unknown licences are
// never imported from Openverse.
export const OPENVERSE_ALLOWED_LICENSES = ["cc0", "pdm", "by"] as const;
export type OpenverseAllowedLicense = (typeof OPENVERSE_ALLOWED_LICENSES)[number];

export function isOpenverseLicenseAllowed(
  value: string | null | undefined,
): value is OpenverseAllowedLicense {
  if (!value) return false;
  return (OPENVERSE_ALLOWED_LICENSES as readonly string[]).includes(value.toLowerCase());
}

export function openverseLicenseName(license: string, version?: string | null): string {
  const suffix = version?.trim() ? ` ${version.trim()}` : "";
  switch (license.toLowerCase()) {
    case "cc0":
      return `CC0${suffix || " 1.0"}`;
    case "pdm":
      return `Public Domain Mark${suffix || " 1.0"}`;
    case "by":
      return `CC BY${suffix}`;
    default:
      return license;
  }
}

// Used to warn about manually supplied images whose stated licence may not fit a
// commercial gym site. Manual licences are recorded, not rewritten.
export function licenseLooksRestrictedForCommercialUse(name: string): boolean {
  return /\b(?:nc|non[- ]?commercial|nd|no[- ]?deriv(?:ative)?s?|sa|share[- ]?alike|all rights reserved)\b/i.test(
    name,
  );
}
