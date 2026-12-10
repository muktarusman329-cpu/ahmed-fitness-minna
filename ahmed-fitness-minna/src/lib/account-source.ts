import "server-only";

/**
 * Admin provisioning creates the account and then sends the set-password
 * invitation, so the same address must not also receive a self-service welcome
 * message. The provisioning call tags its own auth context with this header and
 * the user-create hook reads it back.
 */
export const ACCOUNT_SOURCE_HEADER = "x-ahmed-account-source";
export const PROVISIONED_ACCOUNT_SOURCE = "provisioned";

/**
 * A server-side auth call may hand the context headers over as a `Headers`
 * instance or as a plain record, depending on how the endpoint was entered.
 */
export function readContextHeader(
  context: { headers?: unknown } | null | undefined,
  name: string,
): string {
  const headers = context?.headers;
  if (!headers) return "";
  if (headers instanceof Headers) return headers.get(name) ?? "";
  const entry = (headers as Record<string, unknown>)[name] ??
    (headers as Record<string, unknown>)[name.toLowerCase()];
  const value = Array.isArray(entry) ? entry[0] : entry;
  return typeof value === "string" ? value : "";
}

export function isProvisionedAccountContext(
  context: { headers?: unknown } | null | undefined,
): boolean {
  return (
    readContextHeader(context, ACCOUNT_SOURCE_HEADER) === PROVISIONED_ACCOUNT_SOURCE
  );
}

/**
 * The library hands the originating request to outbound-mail hooks, so the same
 * tag decides whether a self-service verification email is worth sending.
 */
export function isProvisionedAccountRequest(
  request: Request | undefined | null,
): boolean {
  if (!(request instanceof Request)) return false;
  return request.headers.get(ACCOUNT_SOURCE_HEADER) === PROVISIONED_ACCOUNT_SOURCE;
}
