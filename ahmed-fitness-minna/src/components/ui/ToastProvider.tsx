"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CloseIcon, StatusIcon } from "@/components/ui/Icons";

export type ToastVariant = "success" | "error" | "warning" | "info";

export type ToastOptions = {
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
  action?: { label: string; onClick: () => void };
};

export type ToastItem = Omit<ToastOptions, "duration"> & { id: number; variant: ToastVariant; duration: number };
type ToastContextValue = {
  showToast: (toast: string | ToastOptions, variant?: ToastVariant) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);
const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 4200,
  error: 7000,
  warning: 6000,
  info: 4500,
};

export function shouldSuppressDuplicateToast(recent: Map<string, number>, key: string, now: number): boolean {
  const previous = recent.get(key);
  if (previous !== undefined && now - previous < 1200) return true;
  recent.set(key, now);
  for (const [recentKey, at] of recent) {
    if (now - at > 5000) recent.delete(recentKey);
  }
  return false;
}

export function dismissToastItem(items: ToastItem[], id: number): ToastItem[] {
  return items.filter((toast) => toast.id !== id);
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider.");
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const recent = useRef(new Map<string, number>());

  const dismiss = useCallback((id: number) => {
    setToasts((current) => dismissToastItem(current, id));
  }, []);

  const showToast = useCallback((input: string | ToastOptions, legacyVariant: ToastVariant = "success") => {
    const options: ToastOptions = typeof input === "string"
      ? { title: input.trim(), variant: legacyVariant }
      : { ...input, title: input.title.trim(), description: input.description?.trim() };
    if (!options.title) return;
    const variant = options.variant ?? "success";
    const key = `${variant}\u0000${options.title}\u0000${options.description ?? ""}`;
    const now = Date.now();
    if (shouldSuppressDuplicateToast(recent.current, key, now)) return;
    nextId.current += 1;
    const id = nextId.current;
    setToasts((current) => [...current.slice(-2), {
      ...options,
      id,
      variant,
      duration: options.duration ?? DEFAULT_DURATION[variant],
    }]);
  }, []);

  useEffect(() => {
    let pending: string | null = null;
    try {
      pending = window.sessionStorage.getItem("ahmed-fitness:google-sign-in-pending");
      window.sessionStorage.removeItem("ahmed-fitness:google-sign-in-pending");
    } catch {
      return;
    }
    const startedAt = Number(pending);
    if (!pending || !Number.isFinite(startedAt) || Date.now() - startedAt > 120_000) return;
    const current = new URL(window.location.href);
    const returnedToAuth = current.pathname === "/login" || current.pathname === "/register";
    if (returnedToAuth || current.searchParams.has("error")) {
      showToast({ title: "Google sign-in could not be completed", description: "Try again or use your email and password.", variant: "error" });
    } else {
      showToast({ title: "Signed in with Google", variant: "success" });
    }
  }, [showToast]);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" role="region" aria-label="Notifications" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: number) => void }) {
  useEffect(() => {
    if (toast.duration === 0) return;
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.duration);
    return () => window.clearTimeout(timer);
  }, [onDismiss, toast.duration, toast.id]);

  return (
    <div className={`toast toast--${toast.variant}`} role={toast.variant === "error" ? "alert" : "status"}>
      <span className="toast__icon">
        <StatusIcon tone={toast.variant} size="control" />
      </span>
      <div className="toast__copy">
        <strong>{toast.title}</strong>
        {toast.description ? <p>{toast.description}</p> : null}
      </div>
      {toast.action ? (
        <button className="toast__action" type="button" onClick={toast.action.onClick}>{toast.action.label}</button>
      ) : null}
      <button type="button" className="toast__dismiss" aria-label="Dismiss notification" onClick={() => onDismiss(toast.id)}>
        <CloseIcon size="caption" />
      </button>
    </div>
  );
}
