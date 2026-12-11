# Authentication and access setup

Phase 1 adds email/password accounts, mandatory email verification, password
recovery, server-managed sessions, emailed sign-in codes alongside authenticator
TOTP, role assignments, scoped authorization, and administrative audit
events. Phase 2 adds separate member and trainer business profiles, staff
permission management, trainer assignments, and permission-scoped workspaces.
Phase 3 adds membership plans, subscriptions, server-verified Paystack payments,
and reusable entrance eligibility checks. Phase 4 adds revocable member QR passes,
live entrance verification, and persisted attendance records. The training
feature adds trainer workout plans, scheduled training appointments, progress
records, and the member "My Training" view.

## Configuration

Copy `.env.example` to `.env.local` and set:

- `MONGODB_URI` and `MONGODB_DB` for the deployment database. Production startup
  requires `MONGODB_URI`; Render does not host MongoDB, so point it at a
  reachable deployment such as MongoDB Atlas and allow the platform's outbound
  ranges in the cluster's network access list.
- `BETTER_AUTH_SECRET` to a cryptographically random value of at least 32
  characters. Keep it private and stable between deploys. Production requires it.
- `BETTER_AUTH_URL` to the canonical application origin. Production requires it,
  must use HTTPS, and has no localhost fallback. Keep it aligned with
  `NEXT_PUBLIC_SITE_URL`.
- `NEXT_PUBLIC_SITE_URL` to the canonical public origin. Production requires it,
  must use HTTPS, and has no localhost fallback.
- `AUTH_EMAIL_VERIFICATION_ENABLED` to `true` to require and send email
  verification on signup outside production. Production always requires
  verification regardless of this value, so configure SMTP before deploying.
  Disabling verification outside production permits accounts with unverified
  email addresses to sign in, but does not mark those addresses as verified.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` for
  verification, password recovery, and account invitations. `SMTP_PASS` and
  `SMTP_FROM_EMAIL` are accepted as aliases, with the canonical name winning when
  both are set, and `SMTP_FROM_NAME` supplies the display name when `SMTP_FROM`
  holds only an address. Port 465 uses implicit TLS; other configured ports use
  the SMTP transport's normal STARTTLS negotiation.
- `TRUSTED_PROXY_HOPS` and, when it is greater than zero, `TRUSTED_PROXY_CIDRS`
  describe the reverse proxies in front of the application. Production startup
  fails if they are missing or inconsistent. `TRUSTED_PROXY_HOPS` is a gate, not
  an index: `0` means no proxy is in front of the app and forwarding headers are
  ignored, while `1` or more means a chain exists and must be validated.
  Attribution then walks `X-Forwarded-For` from the right, skipping every
  address that matches a `TRUSTED_PROXY_CIDRS` range and returning the first
  address that does not. The same walk and the same header list are used by the
  application and by Better Auth, so the two layers cannot attribute a request
  differently. `AUTH_IP_ADDRESS_HEADERS` optionally overrides the default
  forwarded-header inspection order for both. Requests with no attributable
  client IP share capped global limits for public endpoints and do not consume
  per-IP login limits.
  `TRUSTED_PROXY_CIDRS` must never contain `0.0.0.0/0` or `::/0`: startup now
  rejects an all-traffic range, because matching every address would trust any
  peer and silently disable IP validation. It must also never be empty when
  `TRUSTED_PROXY_HOPS` is greater than zero, and a range that is missing from it
  leaves the request unattributed rather than guessing.
  On a direct Render deployment (`*.onrender.com`, no custom domain) inbound
  traffic terminates at Render, whose edge sits behind Cloudflare. An observed
  request carried `cf-ray` and `cf-connecting-ip` plus a three-entry
  `X-Forwarded-For` chain: the real client, a Cloudflare edge address, and an
  internal Render hop in private address space. So set `TRUSTED_PROXY_HOPS=3`,
  `TRUSTED_PROXY_CIDRS` = Cloudflare's published ranges from
  <https://www.cloudflare.com/ips-v4> and <https://www.cloudflare.com/ips-v6>
  plus the private ranges that hop can use (`10.0.0.0/8`, `172.16.0.0/12`,
  `192.168.0.0/16`, `fc00::/7`). Render publishes no *inbound* proxy ranges —
  its published IP pages are outbound only — so there is no Render list to copy;
  the private ranges stand in for its internal hop. Trusting private space is
  safe here because an internet attacker cannot originate from it and the walk
  never reaches an entry to the left of a genuine proxy. Re-check the Cloudflare
  ranges before each deploy, since they change occasionally.
  A custom domain or your own Cloudflare account needs the same Cloudflare
  ranges; confirm whether Render's internal hop still appears before fixing a
  hop count. `TRUSTED_PROXY_HOPS=0` is not a harmless way to silence the error
  on a hosted platform — it disables Better Auth IP tracking, skips the per-IP
  login limit, and degrades public rate limiting to a spoofable header
  fingerprint.
  Run `npm run validate:env` to check every production variable before
  deploying; it reports which are missing or invalid and never prints a value.
- `GYM_ID` only if a non-default stable gym identifier is needed. Changing it
  after account provisioning will make the existing role assignments
  inaccessible to this deployment.
- `GYM_FACILITY_ID` only when membership plans use facility restrictions. It is
  read on the server and must match an allowed facility ID entered in a plan;
  leaving it blank causes facility-restricted plans to fail closed at check-in.
- `BETTER_AUTH_SECRET` also protects encrypted QR-pass tokens at rest. Keep it
  stable; after rotating it, members should regenerate their passes.
- `MONGODB_TRANSACTIONS_ENABLED=true` only when the configured MongoDB topology
  supports transactions (replica set or sharded cluster). It is false by
  default for compatibility with standalone MongoDB.
- `PAYSTACK_SECRET_KEY` from a Paystack test-mode account. Never set a live
  secret key during development or expose it through `NEXT_PUBLIC_*`. Configure
  `https://<canonical-origin>/api/payments/paystack/webhook` as the signed
  webhook endpoint and keep `NEXT_PUBLIC_SITE_URL` aligned with the HTTPS origin.

Do not commit `.env`, `.env.local`, bootstrap credentials, mail credentials, or
the Better Auth secret. Email delivery is required for password recovery,
invitations, and signup verification when that feature is enabled.

## Email delivery and Mailtrap testing

Every outbound message goes through `sendAuthEmail` in `src/lib/auth-email.ts`,
which reads its transport settings from the environment only. No credential is
hardcoded, and pages receive nothing but the boolean from
`isAuthEmailConfigured()`, so SMTP settings never reach client code.

Templates live in `src/lib/email-templates.ts` and return
`{ subject, text, html }`. Each one keeps a plain-text part, styles itself inline
with the design system's own tokens (`#E02020` actions, `#B31515` accent text on
light surfaces, `#0A0A0A`, `#FFFFFF`, `#F3F3F3`) inside a 600px table layout with
a 620px media query, and escapes every value before it enters markup. Only
absolute http(s) URLs become buttons, so a crafted display name cannot inject a
link.

| Message | Trigger | Template |
| --- | --- | --- |
| Welcome | a new account is created outside provisioning | `renderWelcomeEmail` |
| Email verification | verification is enabled and an account is created | `renderVerificationEmail` |
| Set a password | `/request-password-reset`, including admin invitations | `renderPasswordResetEmail` |
| Password changed | `/change-password` or `/reset-password` completes | `renderPasswordChangedEmail` |
| Two-factor on or off | `/two-factor/enable` or `/two-factor/disable` | `renderTwoFactorStatusEmail` |
| Email sign-in code | the `otp` half of a two-factor sign-in | `renderEmailOtpEmail` |
| Newsletter confirmation | double opt-in signup | `renderNewsletterConfirmationEmail` |

Welcome mail and the security notices are best-effort: a mailer outage is logged
by error name through `trySendAuthEmail` and never fails the action it reports.
Verification, reset and sign-in-code mail still throw, because those flows cannot
continue without their link or code.

### Testing against a Mailtrap sandbox

1. In Mailtrap open the sandbox project and copy the credentials from
   `Sandbox > Integration`.
2. Put them in `.env.local`, never in a committed file:

   ```dotenv
   SMTP_HOST=sandbox.smtp.mailtrap.io
   SMTP_PORT=2525
   SMTP_USER=<sandbox username>
   SMTP_PASSWORD=<sandbox password>
   SMTP_FROM=gym@lamarfitness.example
   SMTP_FROM_NAME=Lamar Fitness
   AUTH_EMAIL_VERIFICATION_ENABLED=true
   ```

3. Restart the dev server and trigger each flow, then open the sandbox inbox:
   register at `/register` (welcome plus verification), verify a pending account
   from `/login` (EMAIL_NOT_VERIFIED refusal), use
   `/forgot-password` (set-a-password link), complete `/reset-password`
   (password-changed notice), turn two-factor on and off from
   `/account/security` (status notice plus, for an email-code account, the
   six-digit sign-in code on the next attempt), try to enable email codes from an
   owner session (refused, no mail), invite a member from `/admin/members`
   (invitation only, no duplicate welcome), and submit the footer newsletter form
   (confirmation).
4. Sandbox credentials cannot relay to the public internet, so no real mailbox
   receives the mail. If development is pointed at a host that is not a sandbox,
   the transport logs one warning naming that host, and `.env.example` documents
   the same rule.

## Registration verification and emailed sign-in codes

Both workflows below sit on top of Better Auth's own endpoints and the
`twoFactor` plugin's supported `otpOptions`. No parallel token, session or
password path was added, and no code or link is accepted on the client alone.

### Verification at registration

1. `POST /api/auth/sign-up/email` creates the account. `emailVerification`
   sets `sendOnSignUp`, `requireEmailVerification`, and
   `autoSignInAfterVerification: false`, so Better Auth sends the link, answers
   with `token: null` (no session), and refuses password sign-in until the
   address is confirmed.
2. `sendVerificationEmail` builds `${BETTER_AUTH_URL}/verify-email?token=…` and
   hands it to the branded template. The token is Better Auth's HS256 JWT in the
   `verification` collection, stored with `storeIdentifier: "hashed"` and
   `expiresIn: EMAIL_VERIFICATION_TTL_SECONDS` (24 hours).
3. A stateless JWT could otherwise be presented twice and read as two successes.
   `hooks.before` claims it once in the `email-verification-links` collection
   (`src/server/email-verification-links.ts`) before Better Auth validates it; the
   document id is a SHA-256 digest of the token, so the stored record never
   contains a usable link. A replay answers `TOKEN_ALREADY_USED`, a stale token
   answers `TOKEN_EXPIRED`.
4. `/register` treats `token === null` as "check your email" and links to
   `/verify-email`. That page presents each outcome as its own screen (pending,
   verifying, verified, expired, already used, invalid, throttled) and offers
   `POST /api/auth/send-verification-email`, which answers identically whether or
   not the address needs verification. The spent token is removed from the
   address bar with `history.replaceState`.
5. Verifying does not sign anyone in. The success screen links back to `/login`.

While verification is enabled, no protected surface accepts an unverified
address: `requirePageActor` and `requirePageRole` in `src/server/authz.ts`
redirect to `/verify-email`, and `getAuthActor` refuses server-side actor
resolution for the APIs those pages call. An existing unverified account also
cannot be reached through Google: implicit linking stays untrusted for the
provider and requires an already-verified local account with the same address,
and the `databaseHooks.session.create.before` gate refuses any owner or
administrator session created from a `/callback/` path.

### Email sign-in codes

`/two-factor/send-otp` and `/two-factor/verify-otp` are the plugin's own routes.
The plugin generates the code (`digits: 6`, `period: 5` minutes,
`allowedAttempts: 5`) and `sendOTP` delivers it, re-checking that the address is
verified and that the account's role may use codes before the mailer is touched.
`storeOTP: { hash }` writes an HMAC of the code keyed by `BETTER_AUTH_SECRET`
(`hashEmailOtp` in `src/server/two-factor-policy.ts`) instead of the code, so
neither the database nor an audit entry can recover it. Codes live in the same
`twoFactor` record as the TOTP counter, and a code is spent by the plugin's own
single-use and attempt rules.

Which factor a session actually relies on comes from the stored record, not the
`twoFactorEnabled` flag: `resolveSecondFactorMethod` returns `totp` only when a
verified authenticator secret exists and `otp` otherwise. Owner and administrator
pages and APIs require a `totp` record (`hasSatisfiedRoleMfa`), so promoting a
member who uses emailed codes sends them to `/admin/security` to enrol an
authenticator rather than granting access. Member, Trainer and Reception accounts
may use either factor.

At sign-in the plugin answers `twoFactorRedirect: true` plus a signed
`two_factor` cookie. Because `otp` is advertised whenever `sendOTP` is
configured, the client shows the authenticator screen first and only opens the
six-box code screen when `totp` is absent from the advertised methods.

| Guard | Scope | Window | Limit |
| --- | --- | --- | --- |
| `auth-otp-send-ip` | visitor address | 10 min | 20 sends |
| `auth-otp-send-cooldown` | user id | 30 s | 1 send |
| `auth-otp-send-budget` | user id | 10 min | 4 sends |
| `auth-otp-verify-ip` | visitor address | 10 min | 30 attempts |
| `auth-otp-verify-account` | user id | 10 min | 10 attempts |
| `auth-verify-link-get-ip` | visitor address | 10 min | 30 claims |
| `auth-verify-link-email` | email address | 1 h | 5 resends |
| `auth-verify-link-ip` / `-global` | visitor address / all visitors | 1 h | 20 / 200 |

The cooldown is consumed before the delivery budget so a held-down resend button
cannot spend a challenge's whole allowance. Every refusal answers `429` with
`code: "RATE_LIMITED"`, a `retry-after` header and `retryAfterSeconds` in the
body, which the screens count down from instead of inventing their own window.
Deliveries, attempts, blocks, replays and failures are written to `auditLogs` as
`auth.otp.*` and `auth.email-verification.*`; the submitted code is never part of
an audit entry and a resend is recorded as an HMAC of the address.

Codes exist only while both the mailer works and MFA enforcement is on
(`isMfaEnforcementEnabled() && isAuthEmailConfigured()`). Without SMTP,
`/two-factor/send-otp` answers `503 OTP_NOT_CONFIGURED` and the security page
reports that delivery is unavailable rather than offering a factor nobody can
receive.

### Turning email codes on or off

`src/components/auth/SecondFactorPanel.tsx` renders on `/account/security` and on
the trainer and reception profile pages. It calls
`authClient.twoFactor.enable({ password, method: "otp" })` or
`.disable({ password })` after reading the current method server-side, so the
button label matches the state it will change. The same guards apply: a
privileged role gets `403 MFA_METHOD_NOT_ALLOWED`, an unconfigured mailer gets
`503 OTP_NOT_CONFIGURED`, and a wrong password simply fails the change. Disabling
leaves the account protected by its password alone, which the panel states rather
than hiding. An account with an authenticator enrolled is told the app is already
its second factor and is offered no switch.

## Database collections and indexes

Run `npm run db:init` after configuring `MONGODB_URI` and `MONGODB_DB` to
initialize a fresh development database. The command uses the application's
shared MongoDB client, creates missing collections and indexes, and is safe to
run again. It never drops collections or indexes, or inserts business records.
An index-creation conflict or other MongoDB error is reported and exits with a
failure status. Verify the setup by running `npm run db:init` again or inspect
it in `mongosh` with `db.getCollectionNames()` and
`db.getCollection("paymentTransactions").getIndexes()`.
Initialization uses only collection and index operations and does not require
a replica set. Multi-document transactions are disabled unless
`MONGODB_TRANSACTIONS_ENABLED=true`; only enable them on a replica set or
sharded cluster.

The initializer creates the Better Auth `user`, `session`, `account`,
`verification`, `twoFactor`, and `rateLimit` collections. It creates the
application `gyms`, `gymSettings`, `roleAssignments`, `trainerAssignments`,
`auditLogs`, `ownerBootstrap`, `memberProfiles`, `memberCounters`,
`trainerProfiles`, `leads`, `membershipPlans`, `subscriptions`,
`paymentTransactions`, `membershipPasses`, `attendanceRecords`, `workoutPlans`,
`trainingAppointments`, `progressRecords`, and `sharedRateLimits` collections.
The pre-existing `waitlist` collection is not
referenced by the current application and is preserved without modification.

The initializer and application share these index definitions:

- Better Auth: unique `user.email`, unique `session.token`, indexes on
  `session.userId`, `account.userId`, and `verification.identifier`, unique
  `rateLimit.key`, and indexes on `twoFactor.secret` and `twoFactor.userId`.
- `gyms`, `gymSettings`, `memberCounters`, and `ownerBootstrap`: MongoDB's
  built-in unique `_id` index; `gyms` stores the stable identity document keyed
  by `GYM_ID`.
- `gymSettings`: one revisioned settings document keyed by `GYM_ID`, using
  built-in `_id` index. Settings saves use a revision check to reject stale
  edits; the editable fields are overlaid on `gym.config.ts`.
- `roleAssignments`: unique `{ gymId, userId }`, a partial unique
  `{ gymId, role }` index for `role: "Owner"`, and a `{ gymId, role,
  assignedAt }` lookup index.
- `trainerAssignments`: unique `{ gymId, trainerUserId, memberUserId }`,
  trainer/active/assignment-time lookup, and member/active lookup indexes.
- `auditLogs`: gym/time, actor/time, and provisioning-retry lookup indexes.
- `memberProfiles`: unique `{ gymId, userId }` and `{ gymId, memberNumber }`.
  Member profiles remain separate from Better Auth users; `memberCounters`
  uses its built-in `_id` index for atomic number allocation.
- `trainerProfiles`: unique `{ gymId, userId }` and gym/active/update-time
  lookup indexes. Availability is stored as bounded weekly slots; it does not
  represent scheduled sessions.
- `leads`: `{ phone, interest, createdAt }` lookup index. Existing lead records
  remain unchanged.
- `membershipPlans`: gym/status/display-order/creation-time and gym/name
  indexes.
- `subscriptions`: unique gym/payment reference, member/status/expiry and
  member/history indexes, and a partial unique pending-subscription index per
  member.
- `paymentTransactions`: unique gym/reference, member/history and status/date
  indexes, plus partial unique idempotency-key and provider-transaction-ID
  indexes.
- `membershipPasses`: unique gym/member and gym/token-digest indexes. Pass
  tokens are encrypted at rest and indexed by a keyed digest; raw tokens are
  returned only to the authenticated member. Passes expire 90 days after
  issuance and must be renewed by the member; missing-expiry legacy passes are
  invalid and are replaced when the member requests a current pass.
- `attendanceRecords`: unique gym/member/local-day index prevents duplicate
  successful check-ins, with gym/day/time and gym/member/history lookup indexes.
  The local day uses `Africa/Lagos`; records include the verifying staff account
  and whether the member used QR or manual lookup.
- `workoutPlans`: gym/trainer/update-time and gym/member/status/update-time
  indexes. Plans belong to one trainer and one member; member reads require
  `status: "active"`.
- `trainingAppointments`: gym/trainer/start-time and gym/member/start-time
  indexes. Scheduled sessions are created, completed, or cancelled by the
  assigned trainer.
- `progressRecords`: gym/trainer/recorded-time and gym/member/recorded-time
  indexes. Records store measurements entered by the assigned trainer.
- `sharedRateLimits`: TTL index on `expiresAt`; subject identifiers are HMACed
  and not stored in clear text.

Collections may be empty until their workflows run. Better Auth writes user,
session, account, verification, and rate-limit records during authentication;
two-factor records appear only after a user enables that feature. Role
assignments and the gym identity are written during account provisioning.
Member/trainer profiles, assignments, settings, leads, audit events, and owner
bootstrap state are written only by their corresponding management workflows.
Membership plans require administrator entry; subscriptions and payment
transactions require member checkout and verified payment processing.
Membership-pass records are created only when a member requests a QR pass;
attendance records are created only after the server confirms current
membership eligibility.
`sharedRateLimits` receives records only when a protected operation uses the
shared limiter. Initialization itself inserts no documents and does not replace
business data.

The MongoDB database user needs permission to read/write these collections and
create indexes. Ensure backups or point-in-time recovery are enabled before
production launch; test restoration separately from this application. Keep
application database credentials restricted to the required database and
collections where the deployment platform permits it.

## Provisioning the owner

1. Configure the production-equivalent MongoDB, canonical HTTPS URL, and
   secret. Configure SMTP before provisioning; production requires email
   verification, so the bootstrap command fails if mail delivery is not
   configured. SMTP is also required for password recovery and invitations.
2. Set `OWNER_BOOTSTRAP_NAME`, `OWNER_BOOTSTRAP_EMAIL`, and
   `OWNER_BOOTSTRAP_PASSWORD` in the trusted deployment environment or local
   `.env.local`. Use a unique owner email and a strong password of at least 12
   characters.
3. Run `npm run auth:bootstrap` once from the project directory. A per-gym
   database lease and the unique Owner index prevent concurrent or repeated
   successful provisioning.
4. If email verification is enabled, confirm the owner receives and completes
   verification. Otherwise, proceed with the owner account's required MFA
   setup; its email remains unverified.
5. Sign in, follow the mandatory TOTP setup at `/admin/security`, and store the
   one-time backup codes securely.
6. Remove the `OWNER_BOOTSTRAP_*` values from the environment after successful
   provisioning.

The bootstrap command fails if an owner already exists or the selected email
already belongs to an account. A retry after a recorded failure is limited to
the same email and recorded account ID. It fails closed if account creation
succeeded but the process stopped before recording the new ID; resolve that
rare partial state by inspecting the database and logs before manually
reconciling it. There is no public owner or administrator registration path.
Only an owner can provision administrator or trainer accounts; only owners can
give managers explicit permissions. Staff-created member accounts receive a
password-reset invitation; a verification email is sent only when
`AUTH_EMAIL_VERIFICATION_ENABLED=true`. Retrying a failed staff invitation is
allowed only for a matching failed audit, actor, email/name, role, permissions,
and a safe existing role-assignment state.

### Staff activation lifecycle

An invitation is one email, not two. `provisionUser` creates the account with a
random password nobody is shown, assigns the role, records a `staffInvitations`
row keyed `${GYM_ID}:${userId}`, and then asks Better Auth for a password-reset
token. `sendResetPassword` reads that pending row and renders the activation
message instead of the forgotten-password message, so the recipient — not the
client — decides which mail is sent. Setting the password at `/activate` runs
`emailAndPassword.onPasswordReset`, which marks the account's email verified,
flips the row to `accepted`, and audits `staff.invitation.accepted`. That
callback, not `databaseHooks.account.update.after`, is the only reliable notice:
the reset writes the credential account with a bulk update, so the account hook
receives a write summary with no user ID. A self-service reset on an account
with no pending invitation behaves exactly as before and still receives the
"password was changed" notice. The activation window is the library's own token
expiry (`STAFF_INVITATION_TTL_MS` mirrors it); an expired link is recovered by
the owner resending, which refreshes the same row rather than stacking
invitations.

## Authentication and authorization behavior

- Passwords are hashed by Better Auth using its maintained scrypt
  implementation; application code does not implement password cryptography.
- Email verification is always required in production. Outside production it
  is required only when `AUTH_EMAIL_VERIFICATION_ENABLED=true`. When disabled,
  signup does not send a verification email and unverified users can sign in;
  the user record remains unverified. Password-reset emails still require
  working SMTP configuration.
- Existing accounts that were never verified cannot sign in after production
  verification is enforced. They are not permanently locked out: `/verify-email`
  lets them request a new link without signing in, and the owner and invited
  staff receive verification emails during provisioning. Configure and test
  SMTP before deploying this requirement.
- Sessions are opaque, stored server-side in MongoDB, refreshed after 12 hours
  of activity, and expire after 14 days. Cookie caching is disabled so
  revocation is checked against the database.
- Better Auth's database-backed rate limiter protects credential, verification,
  reset, and TOTP routes. Member and staff invitation endpoints use atomic
  MongoDB counters shared across application instances. The endpoints fail
  closed with `503` if the limiter store is unavailable. Rate-limit counters
  store an HMAC of gym, scope, and authenticated actor ID rather than raw
  identifiers.
- Public signup always creates a `Member` role assignment. Roles are read from
  the server-side `roleAssignments` collection, never from browser data.
- Owner and administrator pages and APIs remain blocked until the account has
  verified TOTP. The check reads the stored authenticator rather than the
  `twoFactorEnabled` flag, so an account promoted from a member role while it
  used emailed codes is sent to `/admin/security` to enrol an authenticator
  instead of being granted access. Trainers can access member data only through
  the `trainerAssignments` scope helper; members are limited to their own user ID.
- Manager APIs require explicitly assigned permissions. Owners can provision
  `Administrator`, `Trainer`, or `Reception` accounts. Owners and authorized
  administrators can assign only permissions they are allowed to grant;
  managers cannot edit their own permissions or change an Owner. Owner
  assignment is limited to the bootstrap command. Reception staff can access
  the entrance workspace and attendance records through the existing
  `attendance:verify` permission; this does not grant financial or private
  member-profile access.
- Sensitive provisioning attempts and outcomes are recorded in `auditLogs`.
- Suspension is represented by `roleAssignments.suspendedAt`; protected
  server-side actor resolution denies suspended accounts and deletes their
  sessions. Authorized administrators can suspend or reactivate member
  accounts; both actions invalidate existing sessions.

The admin overview displays only permission-scoped counts from MongoDB and
recent audit activity. The admin settings editor requires `settings:read` to
view settings (read-only actors see disabled controls) and `settings:write` to
save; the write permission is enforced again by the settings API. It persists
configured brand, contact, homepage, legal, enquiry and explicitly assigned
local image paths in `gymSettings`; image paths are restricted to local public
paths and must be visually verified after assignment.
The `/admin/members` page provides a searchable, paginated member directory,
profile editing, staff-assisted invitations, and permission-gated suspension.
Private member fields are returned only to the member or staff with
`members:private:read`. Administrators without that permission cannot search
members by email or phone.

The `/admin/trainers` page manages profiles, qualifications, specialties,
weekly availability, and active member assignments. A trainer's workspace
lists only active assigned members; individual profile reads re-check the
assignment server-side. The `/admin/staff` page displays staff accounts and
provides role-limited permission controls. `/account` shows the member's
revocable QR pass and recorded attendance history. A pass expires after 90
days; regeneration immediately invalidates the previous pass. If
`BETTER_AUTH_SECRET` is rotated, existing passes cannot be decrypted or
verified; members must issue new passes after rotation. `/reception` uses the
ZXing browser QR decoder with camera permission handling and manual
member-number lookup. Camera access requires a secure context and a browser
that supports `getUserMedia`; manual lookup remains available otherwise.
Every check-in calls the shared `checkMembershipAccess()` service; a pass never
grants access by itself. A member can have one successful check-in per
`Africa/Lagos` calendar day. The admin attendance view requires the existing
`attendance:verify` permission.

The public pages read the persisted settings overlay at request time. MongoDB
availability is therefore required for public page rendering; the static
`gym.config.ts` content is not used as a silent fallback when MongoDB fails.

## Operations and known limits

- No existing member accounts are migrated: the previous system had no user
  authentication. Existing lead records remain in `leads`. Member profile
  documents are created idempotently when a member first enters the member
  workspace or appears in the authorized member directory.
- MongoDB's single-document atomic updates, unique indexes, retry guards, and
  fail-closed authorization make a replica set unnecessary for correctness of
  the initial identity and people workflows. Profile creation and member
  numbering use unique indexes and atomic single-document updates; account
  provisioning may span Better Auth, role assignments, profiles, email, and
  audit logs, so retry handling is used instead of claiming cross-collection
  atomicity. A standalone MongoDB deployment can run the current workflows,
  though a replica set is recommended for production availability and is
  required if multi-document transactions are enabled. The adapter's optional
  transaction setting does not make the entire application-level provisioning
  workflow one atomic transaction.
- Cross-collection provisioning can still partially complete if MongoDB or
  SMTP fails. The application records failed attempts and safely resumes
  recognized staff invitations; authorization remains denied if role
  assignment is missing. Owner bootstrap intentionally fails closed on an
  ambiguous partial account creation and may require manual reconciliation.
- Email is sent synchronously so delivery failures are visible. Failed staff
  and member invitations can be retried through the guarded provisioning path.
  A member can request a new verification or reset email.
- Password reset revokes active sessions. Users can also explicitly sign out;
  no session management UI or administrative account recovery tool is included
  in this phase.
- Better Auth enforces trusted origins using the configured canonical base URL
  and manages secure, HTTP-only session cookies; production must use HTTPS.
  Email links are bearer tokens and must never be logged or shared. The
  application logs error names only for authentication/provisioning failures,
  not credentials, reset links, session tokens, or backup codes.
- Audit entries are application-level records, not tamper-proof storage.
  Restrict database credentials, monitor administrative access, configure
  retention, and retain protected backups or point-in-time recovery.
- Configure and monitor SMTP delivery, MongoDB backups, shared rate-limit
  behavior, and audit-log retention in the deployment environment.
- Trainer schedules, workout plans, and progress history are available only
  through the trainer's active member assignments. Trainers create and update
  plans, schedule sessions, and record progress for assigned members; members
  see only their own programme at `/account/training`. Removing an assignment
  immediately hides the trainer's records for that member, but it does not
  delete records already created because members retain their own history.
  Membership plans, prices, and benefits remain empty until the owner supplies
  real business records. Subscription, payment, and access eligibility history
  is stored only after real server processing. Camera scanning requires a
  supported browser and secure context; manual lookup remains available when
  camera access is unavailable.
