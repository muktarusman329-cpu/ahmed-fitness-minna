"use client";

import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";

export type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Accessible name. Use `title` instead when a visible heading should double as the name. */
  ariaLabel?: string;
  title?: ReactNode;
  description?: ReactNode;
  className?: string;
  /** Close when the area outside the panel is clicked. */
  backdropDismiss?: boolean;
  children: ReactNode;
};

/**
 * Native `<dialog>` wrapper that owns the parts every surface was repeating: modal
 * presentation, body scroll locking and restoration. Escape and focus return to the
 * invoking element are provided by the dialog element itself.
 */
export function Dialog({
  open,
  onOpenChange,
  ariaLabel,
  title,
  description,
  className,
  backdropDismiss = true,
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousOverflow = useRef("");
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const descriptionId = `${baseId}-desc`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      previousOverflow.current = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }

    // A dialog removed from the tree while still open never fires "close", so the
    // scroll lock taken above would leak onto every page that mounts it conditionally.
    return () => {
      if (dialog.open) document.body.style.overflow = previousOverflow.current;
    };
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      document.body.style.overflow = previousOverflow.current;
      onOpenChange(false);
    };

    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (backdropDismiss && event.target === event.currentTarget) onOpenChange(false);
  }

  return (
    <dialog
      ref={dialogRef}
      className={className}
      aria-label={title ? undefined : ariaLabel}
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={description ? descriptionId : undefined}
      onClick={handleBackdropClick}
    >
      {title ? (
        <h2 className="dialog__title" id={titleId}>
          {title}
        </h2>
      ) : null}
      {description ? (
        <p className="dialog__description" id={descriptionId}>
          {description}
        </p>
      ) : null}
      {children}
    </dialog>
  );
}
