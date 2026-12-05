"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type ApiPayload = Record<string, unknown> | null;

async function readPayload(response: Response): Promise<ApiPayload> {
  try {
    return (await response.json()) as ApiPayload;
  } catch {
    return null;
  }
}

function payloadMessage(payload: ApiPayload): string | null {
  return typeof payload?.message === "string" ? payload.message : null;
}

export type TrainingListState<T> = {
  items: T[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export function useTrainingList<T>(url: string | null): TrainingListState<T> {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(Boolean(url));
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    if (!url) {
      setItems([]);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    requestId.current += 1;
    const currentRequest = requestId.current;
    setItems([]);
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const response = await fetch(url, {
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const payload = await readPayload(response);
        if (!response.ok) {
          throw new Error(
            payloadMessage(payload) ?? "This section could not be loaded. Try again.",
          );
        }
        if (currentRequest !== requestId.current) return;
        const nextItems = payload && Array.isArray(payload.items) ? payload.items : [];
        setItems(nextItems as T[]);
      } catch (caught) {
        if (controller.signal.aborted || currentRequest !== requestId.current) return;
        setError(
          caught instanceof Error
            ? caught.message
            : "This section could not be loaded. Try again.",
        );
      } finally {
        if (currentRequest === requestId.current) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [url, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);

  return { items, loading, error, reload };
}

export async function sendTrainingMutation(
  url: string,
  method: "POST" | "PATCH",
  body: Record<string, unknown>,
): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("The network request failed. Check your connection and try again.");
  }
  const payload = await readPayload(response);
  if (!response.ok) {
    throw new Error(
      payloadMessage(payload) ?? "That change could not be saved. Try again.",
    );
  }
  return payloadMessage(payload) ?? "Saved.";
}
