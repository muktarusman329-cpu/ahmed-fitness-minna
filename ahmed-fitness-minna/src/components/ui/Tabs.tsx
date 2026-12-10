"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";

export type TabItem = {
  id: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
  className?: string;
};

export type TabsProps = {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  /** Names the tablist for screen readers, e.g. "Training day". */
  ariaLabel: string;
  /** Prefix for the generated tab/panel ids. Required when several tablists share a page. */
  idPrefix: string;
  /** Wrapper class. When omitted, the tablist and panel render without an extra wrapper element. */
  className?: string;
  /** Replaces the `tabs` class when a surface already owns the tablist styling. */
  tabsClassName?: string;
  /** Replaces the `tab` class on each trigger. */
  tabClassName?: string;
  /** Replaces `tab--active`; pass the legacy state hook a surface already styles. */
  activeClassName?: string;
  panelClassName?: string;
};

export type TabStopKey = "ArrowLeft" | "ArrowRight" | "Home" | "End";

/**
 * Pure tab-stop resolution: only enabled tabs are reachable, movement skips disabled
 * tabs in the direction of travel (so a disabled tab left of the selection never
 * traps focus) and wraps at the ends. Home/End land on the first/last enabled tab.
 */
export function nextTabStop(
  tabs: readonly { disabled?: boolean }[],
  fromIndex: number,
  key: TabStopKey,
): number | null {
  const enabled: number[] = [];
  tabs.forEach((tab, index) => {
    if (!tab.disabled) enabled.push(index);
  });
  if (enabled.length === 0) return null;
  if (key === "Home") return enabled[0];
  if (key === "End") return enabled[enabled.length - 1];
  if (key === "ArrowRight") return enabled.find((index) => index > fromIndex) ?? enabled[0];
  return [...enabled].reverse().find((index) => index < fromIndex) ?? enabled[enabled.length - 1];
}

export function Tabs({
  tabs,
  value,
  onChange,
  ariaLabel,
  idPrefix,
  className,
  tabsClassName,
  tabClassName,
  activeClassName,
  panelClassName,
}: TabsProps) {
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const selectedIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === value),
  );
  const active = tabs[selectedIndex];

  function focusTab(key: TabStopKey) {
    const target = nextTabStop(tabs, selectedIndex, key);
    if (target === null) return;
    const tab = tabs[target];
    if (!tab) return;
    tabRefs.current.get(tab.id)?.focus();
    onChange(tab.id);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key === "ArrowRight" ||
      event.key === "ArrowLeft" ||
      event.key === "Home" ||
      event.key === "End"
    ) {
      focusTab(event.key);
      event.preventDefault();
    }
  }

  const tablist = (
    <div
      className={tabsClassName ?? "tabs"}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
    >
      {tabs.map((tab, index) => (
        // Only the selected tab has a panel in the DOM, so the others advertise no reference.
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${idPrefix}-tab-${tab.id}`}
          ref={(node) => {
            if (node) tabRefs.current.set(tab.id, node);
            else tabRefs.current.delete(tab.id);
          }}
          aria-selected={index === selectedIndex}
          aria-controls={index === selectedIndex ? `${idPrefix}-panel-${tab.id}` : undefined}
          tabIndex={index === selectedIndex ? 0 : -1}
          disabled={tab.disabled}
          className={[
            tabClassName ?? "tab",
            tab.className,
            index === selectedIndex ? activeClassName ?? "tab--active" : null,
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );

  const panel = active ? (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${active.id}`}
      aria-labelledby={`${idPrefix}-tab-${active.id}`}
      tabIndex={0}
      className={["tabpanel", panelClassName].filter(Boolean).join(" ")}
    >
      {active.content}
    </div>
  ) : null;

  // Without an explicit wrapper class the tablist and panel stay direct children
  // of whatever surface embeds them, so existing layout selectors keep working.
  if (!className) return <>{tablist}{panel}</>;

  return (
    <div className={className}>
      {tablist}
      {panel}
    </div>
  );
}
