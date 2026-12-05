import "server-only";

export type Settled<T> = { ok: true; value: T } | { ok: false };

export async function settleData<T>(
  promise: Promise<T>,
  label?: string,
): Promise<Settled<T>> {
  try {
    return { ok: true, value: await promise };
  } catch (error) {
    console.error(
      `[data] ${label ?? "query"} failed:`,
      error instanceof Error ? error.message : error,
    );
    return { ok: false };
  }
}

export async function trackFailure<T>(
  promise: Promise<T>,
  label: string,
  failures: string[],
): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    failures.push(label);
    console.error(
      `[data] ${label} failed:`,
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}
