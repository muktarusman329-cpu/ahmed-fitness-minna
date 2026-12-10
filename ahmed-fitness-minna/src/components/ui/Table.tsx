import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon } from "@/components/ui/Icons";

export type TableVariant = "admin" | "reception" | "member";

const VARIANT_CLASS: Record<TableVariant, string> = {
  admin: "people-table",
  reception: "reception-table",
  member: "member-portal-table",
};

export type TableProps = {
  /** Accessible name for the scrollable region, announced as "… table, region". */
  label: string;
  variant?: TableVariant;
  /** Extra table classes for surface-specific tweaks, e.g. `member-attendance-table`. */
  className?: string;
  /** Column group, head and body markup stays with the feature that owns the data. */
  children: ReactNode;
};

/**
 * Horizontal-scroll shell for data tables. The region wrapper keeps keyboard users
 * able to scroll wide tables, which is the part every surface kept forgetting.
 */
export function Table({ label, variant = "admin", className, children }: TableProps) {
  const base = VARIANT_CLASS[variant];

  return (
    <div className={`${base}-wrap`} role="region" aria-label={label} tabIndex={0}>
      <table className={[base, className].filter(Boolean).join(" ")}>{children}</table>
    </div>
  );
}

export type SortDirection = "ascending" | "descending";

export type ThProps = {
  children: ReactNode;
  className?: string;
  /** Present when the column can be ordered; the button toggles between directions. */
  sort?: { direction: SortDirection | null; onToggle: () => void };
};

export function Th({ children, className, sort }: ThProps) {
  return (
    <th scope="col" className={className} aria-sort={sort ? sort.direction ?? "none" : undefined}>
      {sort ? (
        <Button variant="ghost" size="compact" onClick={sort.onToggle}>
          {children}
          {/* Unsorted shows a neutral cue: the next click sorts descending, not ascending. */}
          {sort.direction === "descending" ? (
            <ArrowDownIcon size="micro" />
          ) : sort.direction === "ascending" ? (
            <ArrowUpIcon size="micro" />
          ) : (
            <ArrowUpDownIcon size="micro" />
          )}
        </Button>
      ) : (
        children
      )}
    </th>
  );
}
