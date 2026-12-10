const GENERIC_FAILURE =
  "Google sign-in could not be completed. Try again, or use your email and password.";
const TRANSIENT_FAILURE =
  "That Google sign-in attempt expired or could not be verified. Start again from this page.";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied: "Google sign-in was cancelled. You can try again or use your email and password.",
  state_mismatch: TRANSIENT_FAILURE,
  state_not_found: TRANSIENT_FAILURE,
  state_expired: TRANSIENT_FAILURE,
  invalid_callback_request: TRANSIENT_FAILURE,
  no_code: TRANSIENT_FAILURE,
  account_not_linked:
    "An account with this email already exists. Sign in with your email and password instead.",
  email_does_not_match:
    "Google returned a different email address for this account. Sign in with your email and password instead.",
  email_not_verified:
    "Google has not verified this email address. Verify it with Google, then try again.",
  email_not_found:
    "Google did not share an email address with this app. Add one to your Google account or use email and password.",
  account_already_linked_to_different_user:
    "This Google account is already connected to another member. Sign in with your email and password instead.",
  unable_to_link_account:
    "This Google account could not be connected to your account. Sign in with your email and password instead.",
  oauth_provider_not_found:
    "Google sign-in is not available right now. Use your email and password or try again later.",
  unable_to_create_session:
    "Owner and administrator accounts sign in with email, password, and authenticator verification. Google sign-in is not available for those roles.",
  issuer_missing: GENERIC_FAILURE,
  issuer_mismatch: GENERIC_FAILURE,
  nonce_binding_missing: GENERIC_FAILURE,
  invalid_code: GENERIC_FAILURE,
  unable_to_get_user_info: GENERIC_FAILURE,
  no_callback_url: GENERIC_FAILURE,
};

function normalizeErrorCode(value: string | string[] | null | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

/**
 * Maps the `?error=` code Better Auth appends to the OAuth error callback URL
 * into a user-facing message. Unknown codes still report a failure so a
 * malformed callback never looks like a cancelled request.
 */
export function getOAuthErrorMessage(value: string | string[] | null | undefined): string | null {
  const code = normalizeErrorCode(value);
  if (!code) return null;
  return OAUTH_ERROR_MESSAGES[code] ?? GENERIC_FAILURE;
}

/**
 * Maps a failed `signIn.social` API call (the provider never redirected) into a
 * user-facing message.
 */
export function getOAuthStartErrorMessage(code: string | null | undefined): string {
  const normalized = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (normalized === "PROVIDER_NOT_FOUND") {
    return "Google sign-in is not configured for this environment. Use your email and password.";
  }
  if (normalized === "TOO_MANY_REQUESTS" || normalized === "RATE_LIMITED") {
    return "Too many attempts. Wait a moment, then try again.";
  }
  return "We could not start Google sign-in. Try again, or use your email and password.";
}
