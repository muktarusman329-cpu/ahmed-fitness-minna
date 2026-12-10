"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";

type InlineActionPanelProps = {
  actionLabel: string;
  closeLabel?: string;
  eyebrow: string;
  title: string;
  hint?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
};

export function InlineActionPanel({
  actionLabel,
  closeLabel = "Close",
  eyebrow,
  title,
  hint,
  open: controlledOpen,
  onOpenChange,
  children,
}: InlineActionPanelProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const panelId = useId();
  const panelRef = useRef<HTMLElement>(null);

  function setOpen(next: boolean) {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  }

  useEffect(() => {
    if (!open) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panelRef.current?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "nearest",
    });
  }, [open]);

  return (
    <div className="admin-inline-action">
      <div className="admin-inline-action__bar">
        <Button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true">{open ? "×" : "+"}</span>
          {open ? closeLabel : actionLabel}
        </Button>
      </div>
      {open ? (
        <section
          ref={panelRef}
          className="people-card admin-inline-action__panel"
          id={panelId}
          aria-labelledby={`${panelId}-title`}
        >
          <div>
            <p className="dashboard-empty__index">{eyebrow}</p>
            <h2 id={`${panelId}-title`}>{title}</h2>
          </div>
          {hint ? <p className="people-hint">{hint}</p> : null}
          {children}
        </section>
      ) : null}
    </div>
  );
}
