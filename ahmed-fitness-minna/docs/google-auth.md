# Google sign-in

Google is an optional social provider on top of the existing Better Auth
email/password setup. Email and password remain the primary method; nothing in
this document replaces Better Auth or adds another auth framework.

> **Status:** the code path is implemented and covered by mocked tests, but
> Google authentication is **not operational** until real Google OAuth
> credentials are placed in the environment and the callback URL below is
> registered in Google Cloud Console. Do not announce Google sign-in as live
> before an end-to-end login with real credentials succeeds.

## Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | with secret | OAuth 2.0 Web application client ID. |
| `GOOGLE_CLIENT_SECRET` | with ID | Server-only. Never sent to the browser or committed. |

Google is registered only when **both** variables are non-empty. A partial pair
leaves the provider off and the login/registration pages show a disabled
"Continue with Google" button with an explanatory note. Everything else keeps
working.

## Exact callback URL

Better Auth derives the OAuth redirect from `BETTER_AUTH_URL` plus its default
`/api/auth` base path and the provider id (verified against the installed
`better-auth@1.7.29`):

```
${BETTER_AUTH_URL}/api/auth/callback/google
```

Examples:

- Local dev (`BETTER_AUTH_URL=http://localhost:3000`):
  `http://localhost:3000/api/auth/callback/google`
- Local demo mirror (`BETTER_AUTH_URL=http://localhost:3100`):
  `http://localhost:3100/api/auth/callback/google`
- Production: `https://<your-domain>/api/auth/callback/google`

`BETTER_AUTH_URL` must be the canonical site origin, not the `/api/auth` path.

## Google Cloud Console setup

1. Create or select a project at <https://console.cloud.google.com/>.
2. **APIs & Services → OAuth consent screen**
   - User type: **External**.
   - App name, user support email, developer contact email.
   - Scopes: `openid`, `email`, `profile`. No other Google APIs are requested.
   - While the app is in **Testing**, add every pilot Google account under
     **Test users**. Publishing requires Google review for the branding fields.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   - Application type: **Web application**.
   - **Authorized JavaScript origins** (scheme + host + port, no path):
     - `http://localhost:3000` (dev)
     - `http://localhost:3100` (demo mirror, only if you test Google there)
     - `https://<your-domain>` (production)
   - **Authorized redirect URIs** (exact match, no trailing slash):
     - `http://localhost:3000/api/auth/callback/google`
     - `http://localhost:3100/api/auth/callback/google` (mirror, optional)
     - `https://<your-domain>/api/auth/callback/google`
4. Copy the client ID and client secret into `.env.local` as
   `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. Never commit `.env.local`.
5. Restart the dev server so the provider is registered, then verify the login
   and registration pages show the Google button.

Google rejects mismatched redirect URIs before the app sees the callback; that
error appears on Google's own page, not in the app UI.

## What a Google sign-in does

- **New Google user:** Better Auth creates a Better Auth user with the Google
  name, verified email, and avatar URL. The existing `user.create.after`
  database hook assigns the **Member** role server-side. No plan, permission,
  or staff role can be requested through the OAuth flow, and none is granted.
- **Existing user, account already linked:** the existing user and role are
  reused; the session is issued through the normal Better Auth session path.
- **Existing user, first Google sign-in:** implicit account linking is allowed
  only when **all** of these hold:
  1. Google reports `email_verified: true`;
  2. the local Better Auth user already has `emailVerified: true`;
  3. both email addresses match (case-insensitively);
  4. `allowDifferentEmails` is disabled (default) and `trustedProviders` does
     not include Google.

  Otherwise Better Auth refuses the link and the user is sent back to the page
  with `?error=account_not_linked` (or `email_does_not_match`). There is no
  automatic link based on an unverified email, so an attacker cannot pre-create
  an account at someone else's address and absorb their Google identity.
- **Existing user, role/permissions:** sign-in never calls role assignment for
  existing users. Roles, permissions, suspension state, and profile fields are
  preserved. `updateUserInfoOnLink` is off, so linking does not overwrite the
  local profile.
- **Avatar:** Google's `picture` URL is stored on the Better Auth `user.image`
  only if Better Auth's default profile mapping persists it. The app's
  `safeAvatarImage` allowlist accepts only local asset paths or Cloudinary
  URLs, so a Google-hosted image is **not** rendered as a member/staff photo
  and private member images are never exposed through OAuth.
- **MFA:** Better Auth's TOTP challenge only runs for email sign-in, so a
  `session.create.before` hook refuses OAuth callback sessions for **Owner**
  and **Administrator** roles whenever MFA enforcement is on (always in
  production). Those accounts get `unable_to_create_session` and must sign in
  with email, password, and their authenticator. Trainer, Reception, and
  Member sessions pass through the existing origin/suspension/permission
  checks in `src/server/authz.ts`.
- **Tokens:** OAuth access/refresh/ID tokens are encrypted with
  `account.encryptOAuthTokens: true`.

## Rate limiting and state

- Better Auth's per-path rule `/sign-in/social` allows 20 requests per minute
  per client, matching the existing coarse backstop for email endpoints.
- `state`, PKCE, and the state cookie/database record are kept at Better Auth
  defaults; `skipStateCookieCheck` stays off. Expired or mismatched state
  redirects with `state_mismatch` / `state_not_found`, which the UI reports as
  an expired attempt.
- The existing route wrapper in `app/api/auth/[...all]/route.ts` already
  audits and throttles email flows and passes this endpoint through unchanged.

## User-facing error codes

Better Auth redirects to `/login?error=<code>` or `/register?error=<code>`.
`src/lib/auth-oauth.ts` maps the known codes:

| Code | Message intent |
| --- | --- |
| `access_denied` | Google sign-in was cancelled. |
| `state_mismatch`, `state_not_found`, `state_expired`, `invalid_callback_request` | Attempt expired or could not be verified; start again. |
| `account_not_linked` | Account exists; use email and password. |
| `email_does_not_match` | Google returned a different email. |
| `email_not_verified` | Google has not verified that email. |
| `email_not_found` | Google shared no email address. |
| `account_already_linked_to_different_user`, `unable_to_link_account` | Google account already belongs to another member. |
| `unable_to_create_session` | Owner/administrator accounts must use email + authenticator. |
| `oauth_provider_not_found` | Provider unavailable (usually missing credentials). |
| anything else | Generic failure; retry or use email/password. |

## Verification checklist

1. `.env.local` has both Google variables; restart the server.
2. `/login` and `/register` show the Google button and the "or continue with
   email" divider; the existing email forms still submit normally.
3. Google account in Testing list → consent → back to `/dashboard` with a
   session; new user has the `Member` role in `roleAssignments`.
4. Cancel on Google's consent screen → returns to the page with the cancelled
   message.
5. Sign in with an email that already has a password account but is not
   verified locally → `account_not_linked` message, no link created.
6. Remove `GOOGLE_CLIENT_SECRET`, restart → button is disabled with the
   configuration note; email sign-in still works.

Automated coverage: `src/lib/auth-config.test.ts`, `src/lib/auth-oauth.test.ts`,
`src/lib/auth.test.ts`, and `src/app/api/auth/[...all]/route.test.ts`
(provider registration, linking policy, rate-limit rule, role hook, delegation,
callback passthrough).
