# LAMAR FITNESS

The LAMAR FITNESS website and identity foundation. The site uses only confirmed
brand information; business details and content remain unpublished until
provided and approved.

## Development

```bash
npm install
Copy-Item .env.example .env.local
npm run dev
```

Configure local MongoDB, authentication, and email settings in `.env.local`.
Never commit that file or paste its secrets into chat, screenshots, or tickets.
See [AUTHENTICATION.md](AUTHENTICATION.md) for identity setup and secure owner
provisioning, and [docs/mongodb-setup.md](docs/mongodb-setup.md) for the
replica-set requirement (transactions are required for payments).

## Verification

```bash
npm run validate:config
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
```

## Project structure

- `gym.config.ts` contains the confirmed LAMAR FITNESS brand and leaves
  unprovided business details unset; the authorized admin settings editor
  stores approved changes in MongoDB and overlays them on this baseline.
- `public/content/logo-full.png` is the primary white lockup for dark surfaces,
  and `public/content/logo.png` doubles as the favicon/app icon and the light-
  surface monogram. `public/content/brand/lamar-logo-dark.png` is the lockup for
  light surfaces; `public/content/brand/lamar-mark.png` is the standalone LF
  symbol. Those four files are the complete brand-asset set.
- `src/app/(marketing)/` contains the public website routes.
- `src/app/(auth)/`, `src/app/(admin)/`, `src/app/(member)/`,
  `src/app/(trainer)/`, and `src/app/(reception)/` contain authentication and
  role-specific workspace pages.
- `src/app/api/leads/` preserves lead submission and export endpoints.
- `src/app/api/admin/settings/` provides permission-protected business
  settings reads and updates.
- `src/server/` contains authentication, authorization, settings persistence,
  and permission-scoped operational data access.

Unconfigured sections display an explicit empty state. There are no published
membership prices, staff profiles, reviews, schedules, contact details, or
fitness facility images until real details are supplied. The enquiry form is
disabled until its consent and privacy information are configured; the lead
API remains available.

## Image workflow

New approved images belong in the relevant folder under `public/images/`.
Provide image-to-section assignments before adding paths to page configuration.
Existing logo assets remain in `public/content/`; unassigned candidate images
are not used by active pages.

## Configuration and deployment

`gym.config.ts` is the initial source for site content. Authorized business
settings are persisted in the `gymSettings` MongoDB collection. Do not populate
contact, pricing, legal, staff, schedule, or member information without
business confirmation. In production, `NEXT_PUBLIC_SITE_URL`,
`BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET` are required; the server fails at
startup if they are missing or invalid, and localhost fallbacks are disabled.
`NEXT_PUBLIC_SITE_URL` should be set to the deployed canonical URL; without it
production does not invent a domain.

MongoDB must be available to render public routes because current persisted
settings are loaded at request time. If MongoDB is unavailable, the application
surfaces that failure rather than silently reverting to older content.

The first owner account is provisioned with `npm run auth:bootstrap` using
one-time credentials from `.env.local`. Remove those bootstrap values after
provisioning. See [AUTHENTICATION.md](AUTHENTICATION.md) for required database,
session, email, and deployment settings.
