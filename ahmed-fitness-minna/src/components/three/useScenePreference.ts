"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

export type SceneReason =
  | "reduced-motion"
  | "save-data"
  | "low-memory"
  | "low-cpu"
  | "no-webgl"
  | "context-lost"
  | "error";

export type SceneStatus = "checking" | "loading" | "live" | "poster";

type NavigatorWithHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const context =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    if (!context) return false;
    const lose = (context as WebGLRenderingContext).getExtension("WEBGL_lose_context");
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function detectReason(): SceneReason | null {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "reduced-motion";

  const navigatorWithHints = navigator as NavigatorWithHints;
  if (navigatorWithHints.connection?.saveData) return "save-data";
  if (typeof navigatorWithHints.deviceMemory === "number" && navigatorWithHints.deviceMemory <= 2) {
    return "low-memory";
  }
  if (
    typeof navigator.hardwareConcurrency === "number" &&
    navigator.hardwareConcurrency > 0 &&
    navigator.hardwareConcurrency <= 2
  ) {
    return "low-cpu";
  }
  if (!hasWebGL()) return "no-webgl";
  return null;
}

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

/**
 * Decides whether the live scene may run at all, then waits for an idle slot
 * so the WebGL chunk never competes with the first paint or the LCP image.
 */
export function useScenePreference() {
  const [status, setStatus] = useState<SceneStatus>("checking");
  const [reason, setReason] = useState<SceneReason | null>(null);

  useEffect(() => {
    const detected = detectReason();
    if (detected) {
      setReason(detected);
      setStatus("poster");
      return;
    }

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => {
      if (media.matches) {
        setReason("reduced-motion");
        setStatus("poster");
      }
    };
    media.addEventListener("change", onMotionChange);

    let cancelIdle: (() => void) | undefined;
    const idleWindow = window as IdleWindow;
    const start = () => setStatus((current) => (current === "checking" ? "loading" : current));

    if (typeof idleWindow.requestIdleCallback === "function") {
      const handle = idleWindow.requestIdleCallback(start, { timeout: 1200 });
      cancelIdle = () => idleWindow.cancelIdleCallback?.(handle);
    } else {
      const handle = window.setTimeout(start, 420);
      cancelIdle = () => window.clearTimeout(handle);
    }

    return () => {
      media.removeEventListener("change", onMotionChange);
      cancelIdle?.();
    };
  }, []);

  const markReady = useCallback(() => setStatus("live"), []);

  const fail = useCallback((nextReason: SceneReason = "context-lost") => {
    setReason(nextReason);
    setStatus("poster");
  }, []);

  return {
    status,
    reason,
    showCanvas: status === "loading" || status === "live",
    markReady,
    fail,
  };
}

/** Pauses rendering when the scene leaves the viewport or the tab is hidden. */
export function useSceneVisibility(ref: RefObject<HTMLElement | null>): boolean {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    let onScreen = true;
    let tabVisible = document.visibilityState === "visible";
    const update = () => setVisible(onScreen && tabVisible);

    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        update();
      },
      { threshold: 0.01 },
    );
    observer.observe(element);

    const onVisibility = () => {
      tabVisible = document.visibilityState === "visible";
      update();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ref]);

  return visible;
}
