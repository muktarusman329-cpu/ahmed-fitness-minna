# Authentication and access setup

Phase 1 adds email/password accounts, email verification and recovery,
server-managed sessions, TOTP multi-factor authentication for privileged
accounts, role assignments, scoped authorization, and administrative audit
events. Phase 2 adds separate member and trainer business profiles, staff
permission management, trainer assignments, and permission-scoped workspaces.
Phase 3 adds membership plans, subscriptions, server-verified Paystack payments,
and reusable entrance eligibility checks. Phase 4 adds revocable member QR passes,
live entrance verification, and persisted attendance records. The training
feature adds trainer workout plans, scheduled training appointments, progress
records, and the member "My Training" view.

## Configuration

Copy `.env.example` to `.env.local` and set:

- `MONGODB_URI` and `MONGODB_DB` for the deployment database.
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
  verification, password recovery, and account invitations. Port 465 uses
  implicit TLS; other configured ports use the SMTP transport's normal
  STARTTLS negotiation.
- `TRUSTED_PROXY_HOPS` and, when it is greater than zero, `TRUSTED_PROXY_CIDRS`
  describe the reverse proxies in front of the application. Production startup
  fails if they are missing or inconsistent. Set the hop count and CIDR list
  only after confirming them against the real deployment topology; a wrong
  value makes client-IP attribution incorrect. `AUTH_IP_ADDRESS_HEADERS`
  optionally overrides the default forwarded-header inspection order.
  Requests with no attributable client IP share capped global limits for
  public endpoints and do not consume per-IP login limits.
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
  verified TOTP. Trainers can access member data only through the
  `trainerAssignments` scope helper; members are limited to their own user ID.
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
