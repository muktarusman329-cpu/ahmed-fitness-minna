import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Provisioning a staff account goes through the same sign-up endpoint a person
 * uses for themselves, and that endpoint hands back a session for the new
 * account. Nobody is holding a browser for it — an Owner is — so the cookies
 * must not ride along on the Owner's response. The call is tagged here and
 * `hooks.after` in `src/lib/auth.ts` drops them before the framework bridge can
 * copy them onto the outgoing response.
 *
 * A tag on the async scope rather than on a request header is deliberate: a
 * header is something a caller can send, and losing your own session on
 * registration should not be a choice the network gets to make for you.
 */
const provisioningScope = new AsyncLocalStorage<{ serverSignUp: true }>();

export function runServerProvisionedSignUp<T>(operation: () => Promise<T>): Promise<T> {
  return provisioningScope.run({ serverSignUp: true }, operation);
}

export function isServerProvisionedSignUp(): boolean {
  return provisioningScope.getStore()?.serverSignUp === true;
}
