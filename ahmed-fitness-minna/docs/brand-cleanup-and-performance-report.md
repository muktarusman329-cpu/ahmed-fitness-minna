# LAMAR FITNESS — Brand Cleanup and Performance Report

Date: 2026-12-08

Scope: legacy brand-asset cleanup, typography and palette consolidation, dead-code
removal, and a measured performance pass. No database records, production data,
authentication/session identifiers, payment behaviour, permissions, or API
contracts were changed. Nothing was committed, pushed, or deployed.

---

## Brand cleanup

### Duplicate assets identified

Hashes were compared with SHA-256 before anything was removed.

| Asset | Finding |
| --- | --- |
| `public/content/brand/lamar-logo-white.png` | Byte-identical to `public/content/logo-full.png` (`fea354cc…`) |
| `public/content/brand/lamar-icon.png` | Byte-identical to `public/content/logo.png` (`8ce9ad59…`) |
| `public/content/brand/lamar-logo-on-red.png` | No import, config, database-path, email, test, seed, or doc reference found |

The two identical copies were pure filename duplicates; keeping them would have
forced future edits to be made twice.

A second hash pass found six unassigned content photos duplicated between
`public/content/gallery/` and `public/content/trainers/` (e.g. `306174474675481372.jpg`,
`1052927587906402493.jpg`, `830069775083351856.jpg`, `tunde.jpg` /
`Athletic Black Man in Sportswear Outdoor Portrait.jpg`). The gallery copies are
referenced by demos and page fallbacks; the trainers copies may be referenced by
database records. They are not brand assets, cannot be proven unreferenced
without database access, and were therefore **retained** and listed here rather
than deleted.

### Assets deleted

- `public/content/brand/lamar-logo-white.png`
- `public/content/brand/lamar-icon.png`
- `public/content/brand/lamar-logo-on-red.png`

`src/components/ui/Logo.tsx` was updated before deletion so its light-surface
monogram uses the database-compatible `/content/logo.png` path instead of the
deleted `brand/lamar-icon.png`.

### Assets retained and why

| Asset | Purpose | Size |
| --- | --- | --- |
| `public/content/logo-full.png` | Primary horizontal white lockup for dark surfaces. Referenced by `gym.config.ts` and by database records (path preserved). | 503,948 B |
| `public/content/brand/lamar-logo-dark.png` | Lockup for light surfaces (`brand.logoOnLight`). | 449,266 B |
| `public/content/brand/lamar-mark.png` | Standalone LF symbol for compact dark surfaces. | 182,810 B |
| `public/content/logo.png` | Favicon/app icon (metadata) and light-surface square monogram. Referenced by config and by database records (path preserved). | 67,460 → 25,476 B |

Both `/content/logo-full.png` and `/content/logo.png` keep their existing paths.
Persisted database settings and metadata point at those exact paths, so renaming
or relocating them was deliberately avoided.

`logo.png` was re-encoded to a 256-colour palette PNG (67,460 → 25,476 bytes,
−62%) and compared visually against the original; the mark, wordmark, and
transparent edges matched. The two large lockups were left at their original
encoding because they are delivered through `next/image` (WebP conversion and
responsive resizing), where recompressing the source would risk visible quality
loss for little transfer benefit.

### Dead brand-era code removed

The following cluster had no remaining consumers (verified by grep across
TypeScript, CSS, JSON, and Markdown before removal):

- `src/components/home/PlanPicker.tsx`
- `src/components/home/PlansVisual.tsx`
- `src/components/home/PatternWaves.tsx` (1,030-line WebGL band; sole consumer of `ogl`)
- `src/components/three/` — `PlansScene.tsx`, `Barbell.tsx`, `SceneBoundary.tsx`, `useScenePreference.ts`, `textures.ts`
- `src/components/ui/FeatureIcon.tsx` (the `featureIconNames` constant remains, and is still used by the settings schema/form)
- `src/app/midnight-neon.css` (unused theme)
- Dead CSS for `.scene-panel*`, `.scene-control`, `.scene-poster`, `.plate-fallback*`, `.plans-layout`, `.plans-visual*`, `.plan-fieldset`, and `.hero-visual` in `globals.css`. `.plan-card` rules were kept because they are shared by marketing, membership, and training panels.

Dependencies removed from `package.json` / `package-lock.json`:

- `three`, `@react-three/fiber`, `@react-three/drei`, `@types/three`, `ogl`
- `@fontsource-variable/inter`, `@fontsource-variable/inter-tight`, `@fontsource-variable/plus-jakarta-sans`, `@fontsource/geist`

`npm uninstall` reported 56 packages removed. No source file imports any of them.

### Fonts removed and final typography structure

There is one font-loading strategy: `src/app/fonts.ts` via `next/font/google`.

| Role | Font | Loading |
| --- | --- | --- |
| Display headings | Sora | Variable font, `display: "swap"` |
| Body/UI | Manrope | Variable font, `display: "swap"` |
| Technical labels/metadata | Space Mono | Static weights 400 and 700 only |

The variables are mapped once in `globals.css`
(`--font-primary`, `--font-display`, `--font-accent`, and the `--type-*`
families). No other `next/font`, Fontsource import, Google Fonts `@import`, or
stray `font-family` declaration exists. The four unused Fontsource packages were
removed. No font weights were loaded beyond those listed above.

### Old colour references removed

- The palette has one source of truth in `:root` in `src/app/globals.css`:
  signature red `#E02020`, hover `#C81C1C`, pressed/text `#B31515`, obsidian
  `#0A0A0A`, pure white `#FFFFFF`, soft white `#F3F3F3`, plus semantic success,
  warning, error, border, muted-text, and focus-ring tokens.
- No `#FF6B3D` or `#B33D1F` occurrence remains in application source, email
  templates, CSS, or config. The only remaining occurrences are inside the
  historical `docs/frontend-completion-report.md`, which records the previous
  palette and is intentionally preserved as history.
- Brand tokens were confirmed against `src/config/theme.ts`
  (`DEFAULT_ACCENT = "#E02020"`, `ACCENT_TEXT_ON_LIGHT = "#B31515"`) and
  `src/lib/email-templates.ts`, which now uses `#E02020`, `#B31515`, `#0A0A0A`,
  `#FFFFFF`, and `#F3F3F3`.
- Semantic status colours, neutral borders, muted text, and focus indicators were
  left intact.

### Documentation corrections

- `AUTHENTICATION.md`: email-token list updated to the current palette; sandbox
  sender changed to `gym@lamarfitness.example`.
- `LICENSES.md`: corrected to LAMAR FITNESS, removed the obsolete Fontsource and
  three.js statements, documented the three current fonts.
- `README.md`: asset description now lists the final four-asset structure and
  each file's purpose.

### Remaining legacy identifiers and compatibility decisions

These are deliberately unchanged because renaming them can break stored data,
sessions, assets, or integrations.

**Class 3 — historical, keep**
- `docs/frontend-completion-report.md` (records the build made under the retired AHMED FITNESS name)
- `docs/demo-content-sources.md` (origin notes for demo imagery)
- Git history and the repository directory name

**Class 4 — infrastructure identifiers requiring a separate migration plan**
- MongoDB database name `ahmed_fitness` (and demo `ahmed_fitness_demo`)
- Cloudinary folder/public-ID prefix `ahmed-fitness/*`
- Hero filenames `ahmed-hero-*.webp` and `ahmed-athlete.webp`, referenced by
  `gym.config.ts`, demo content, and likely database records
- Session/localStorage keys `ahmed-fitness:*`, `ahmed-admin-sidebar-pinned`,
  `ahmed-admin-sidebar-hover-suppressed`, `ahmed-workspace-sidebar:*`
- Account-source header `x-ahmed-account-source`
- Member-number prefix `AF-000001` (`src/server/member-management.ts`)
- Demo seed tag `ahmed-fitness-demo-seed`
- Package name and repository name `ahmed-fitness`
- Demo/e2e email domains `*@sample.ahmedfitness.example`

**Class 5 — temporary compatibility references kept**
- `LEGACY_BRAND_MARKERS` and `replaceLegacyBrandCopy` in
  `src/server/gym-settings.ts` upgrade persisted "AHMED FITNESS" copy in memory
  on read; this keeps existing database settings correct without writing to the
  database.
- The original logo paths were retained (not renamed) so database-referenced
  assets continue to resolve.

No occurrence of `AHMED FITNESS` / `Ahmed Fitness` remains in active user-facing
source. The strings that remain are the compatibility markers above, documentation
history, and infrastructure identifiers.

**Owner confirmation (2026-12-11):** LAMAR FITNESS is the real brand and the AHMED
FITNESS name is retired. Following that decision the unit-test brand fixtures
(`src/lib/manifest.test.ts`, `src/server/receipt-pdf.test.ts`, the admin layout and
security page tests, and both receipt page/route tests) and the `.env.example`
database comment now read LAMAR FITNESS. `LEGACY_BRAND_MARKERS` and
`replaceLegacyBrandCopy` deliberately stay: live records can still hold the old
name, and deleting the shim would make those records display it again rather than
removing it. Retiring the shim needs a one-time content migration that writes to
production records, which is a separate approved operation.

---

## Performance audit

### Environment and method

- Production build (`npm run build`), served with `next start` on port 3000.
- Ephemeral local MongoDB (`mongodb-memory-server`), empty of production data.
- Playwright/Chromium, 1440×900, three runs per page, median reported; metrics
  captured from the Navigation Timing and Performance Observer APIs
  (TTFB, FCP, LCP, CLS, load, transfer, script bytes, request count).
- "Before" was measured on the pre-optimization build; "after" on the final
  build, with the same script and environment.

**Measurement caveat:** the local server and OS file cache were warm for the
after-run, which lowered TTFB/FCP/LCP across every page, including pages whose
code did not change. Those wall-clock drops cannot be attributed to this work.
The deterministic evidence is the production build's per-route first-load
JavaScript, plus the stable transfer/request/script-byte figures.

### Root causes discovered

1. **ZXing was statically imported into every attendance route.**
   `AttendanceWorkspacePanel` imported `BrowserQRCodeReader` at module scope, so
   `/reception` and `/admin/attendance` carried the decoder in their initial
   bundle even before a camera was opened.
2. **`qrcode.react` was statically imported into all auth forms.**
   `AuthForms.tsx` serves login, register, activate, forgot-password, and
   reset-password; only the MFA setup step renders a QR code, yet every auth page
   paid for the renderer.
3. **The hero carousel rendered every slide with `next/image` immediately.**
   Inactive slides stayed inside the viewport, so their `loading="lazy"` status
   did not defer them; all hero photos competed with the active slide.
4. **Dead brand-era code and dependencies remained installed.** The React-Three
   scene, WebGL band, unused icon component, and four Fontsource packages were
   no longer referenced but still present.
5. **Database access was already in good shape.** Dashboard, member, and
   attendance services use parallel `Promise.all` batches, `$facet`
   aggregations, batched status lookups, projections, and request-scoped
   `React.cache`. No N+1 pattern was found in the reviewed paths, so no
   data-layer code was rewritten.

### Files and components changed

- `src/components/attendance/AttendanceWorkspacePanel.tsx` — type-only ZXing
  import, memoized `loadScannerModule()` dynamic import inside `startCamera`,
  and an idle prefetch (only when `canCheckIn`) so reception still opens the
  camera quickly. Camera permission remains an explicit click.
- `src/components/auth/AuthForms.tsx` — `QRCodeSVG` loaded through
  `next/dynamic` with a 208×208 placeholder to avoid CLS.
- `src/components/home/HeroCarousel.tsx` — non-active slides render after the
  page's `load`/idle; the active slide and first slide remain immediate, with
  high/low fetch priority. Manual dot selection mounts that slide immediately.
- `src/app/globals.css` — dead scene/plans CSS removed; `.auth-qr__placeholder`
  added.
- `src/components/ui/Logo.tsx` — light-surface mark points at the canonical
  `/content/logo.png`.
- Deleted components and dependencies as listed under Brand cleanup.

### Backend and database optimizations

- No backend query was changed: review of `admin-dashboard.ts`,
  `member-management.ts`, `attendance-service.ts`, and `content.ts` found the
  request paths already batched and deduplicated. Changing them without a
  measured problem would have added risk.
- No index was created or dropped. Proposed (not applied) changes for a separate
  reviewed migration:
  - `subscriptions`: `{ gymId: 1, status: 1, expiresAt: 1, startsAt: 1 }` for
    active/expiring counts currently served by member-scoped indexes.
  - `paymentTransactions`: `{ gymId: 1, status: 1, paidAt: 1 }` for the revenue
    trend, which currently sorts on `createdAt`.

### Before-and-after measurements

Production build first-load JavaScript (deterministic):

| Route | Before | After |
| --- | --- | --- |
| `/reception` | 236 kB | **113 kB** |
| `/admin/attendance` | 236 kB | **113 kB** |
| `/login`, `/register`, `/forgot-password`, `/reset-password`, `/activate` | 141 kB | **136 kB** |
| `/` | 117 kB | 117 kB |
| Shared baseline | 103 kB | 103 kB |

Public page medians (three runs; see caveat above):

| Page | Before FCP/LCP | After FCP/LCP | Transfer before → after | Script bytes before → after |
| --- | --- | --- | --- | --- |
| `/` | 844 / 844 ms | 836 / 836 ms | 647 → 647 KB | 125 → 125 KB |
| `/pricing` | 808 / 988 ms | 596 / 664 ms | 394 → 393 KB | 124 → 124 KB |
| `/about` | 840 / 848 ms | 720 / 804 ms | 391 → 390 KB | 121 → 121 KB |
| `/contact` | 796 / 888 ms | 640 / 692 ms | 392 → 392 KB | 123 → 123 KB |
| `/login` | 464 / 948 ms | 236 / 448 ms | 413 → 407 KB | 147 → 142 KB |
| `/register` | 464 / 952 ms | 208 / 440 ms | 408 → 402 KB | 147 → 142 KB |
| `/programs` | 648 / 716 ms | 488 / 532 ms | 390 → 390 KB | 121 → 121 KB |
| `/schedule` | 596 / 660 ms | 444 / 488 ms | 392 → 391 KB | 123 → 123 KB |
| `/trainers` | 832 / 840 ms | 440 / 472 ms | 391 → 391 KB | 121 → 121 KB |
| `/gallery` | 664 / 748 ms | 472 / 508 ms | 392 → 392 KB | 122 → 122 KB |
| `/join` | 304 / 304 ms | 196 / 196 ms | 349 → 348 KB | 120 → 120 KB |
| `/membership` | 384 / 820 ms | 264 / 512 ms | 220 → 215 KB | 147 → 142 KB |

Unauthenticated API latency (the endpoints return 401 without a session, so this
measures routing/authorization overhead only):

| Endpoint | Before | After |
| --- | --- | --- |
| `/api/admin/settings` | 24 ms | 17 ms |
| `/api/attendance` | 30 ms | 11 ms |
| `/api/member/membership` | 24 ms | 10 ms |

Client-side transition `/` → `/pricing`: 390 ms before, 339 ms after.

Honest reading of these numbers:

- The **real, attributable wins** are the attendance-route bundle (236 → 113 kB),
  the auth-route bundle (141 → 136 kB), the removal of the entire unused 3D/WebGL
  dependency tree, and smaller auth transfers (−5 to −6 KB).
- The universal FCP/LCP and TTFB improvements are consistent with a warmer local
  environment, not with code differences; home-page transfer and script bytes are
  unchanged.
- The hero deferral did not change home transfer in these runs because
  `requestIdleCallback` fires early on an idle local page, after which all slides
  load. It still prevents inactive slides from competing with first paint on slow
  networks, but no claim of a measured home-page improvement is made.

### Remaining bottlenecks

- `/about` CLS stays at 0.1255 and most marketing pages show 0.0073; the main
  contributor is web-font swap in the fixed header/page heading. It needs a
  dedicated layout/font-metric pass (`size-adjust`/fallback metrics or reduced
  swap-driven reflow), which was not attempted here.
- Authenticated dashboards could not be measured end-to-end in this environment.
  Production mode enforces email verification and TOTP for privileged roles, and
  no real accounts may be created. The data layer was reviewed instead.
- `/admin/settings/[section]` remains 154 kB because it contains the full
  settings editor; it is a privileged, infrequently loaded route.
- The proposed subscriptions and payment indexes are not applied.
- Demo/gallery imagery in `public/content/gallery/` and `public/content/trainers/`
  is unassigned and may never be requested; it was not deleted because database
  references could exist.

---

## Verification

| Check | Result |
| --- | --- |
| `npm run validate:config` | Pass — 6/6 contrast checks |
| `npx tsc --noEmit` | Pass, no errors |
| `npm run lint` | Pass, no findings |
| `npm test` (Vitest) | Pass — 74 files, 707 tests |
| `npm run build` | Pass — exit 0, compiled in 34 s, 2 static pages |
| Duplicate/obsolete brand search | Pass — the three duplicates are gone; only the four intended assets remain |
| Logo reference audit | Pass — config, `Logo.tsx`, demo content, favicon all resolve to retained assets |
| Font reference audit | Pass — single loader, three approved fonts |
| Palette audit | Pass — one token source; no legacy orange in active code |
| Public pages | Loaded in Chromium at 1440×900, metrics captured |
| Login / register pages | Rendered and measured; bundle reduced |
| QR attendance scanning | Code path preserved (same decoder, same controls, explicit camera click). Not exercised against a physical camera. |
| Membership/payment flows | Covered by the existing Vitest suites (all pass); no code in those paths changed |
| Responsive layouts | Not re-screenshotted this pass; CSS changes were limited to deleting unreferenced selectors and adding a fixed-size QR placeholder |
| E2E (Playwright) | **Blocked.** The suite expects a seeded demo database and privileged demo accounts; production-mode startup additionally requires HTTPS/auth environment variables and enforces verification + TOTP. Creating accounts or seeding a shared database is outside the task's safety rules. |

### Cleanup performed

Temporary local infrastructure (ephemeral Mongo process on port 27099, production
server on port 3000, TLS proxy on port 3443, and the measurement script) was
stopped or removed before this report was finalized. Temporary TLS certificates
and measurement JSON remain only in the OS temp directory, not in the repository.

---

## Final assessment

The brand cleanup is genuinely complete for what this task permitted:

- Only four brand assets remain, each with one documented purpose; two were
  byte-identical duplicates and one was entirely unreferenced.
- Typography is one loader with the three approved fonts.
- The palette has one source of truth, email templates and docs were corrected,
  and no legacy orange remains in active code.
- Remaining AHMED references are compatibility markers, demo/test identifiers,
  historical documentation, or infrastructure names that require a separate,
  reviewed migration.

The performance work produced one large, verifiable win and several smaller ones:

- Attendance screens no longer download the QR decoder until the camera is
  opened: **236 → 113 kB** first-load JS on both attendance routes.
- Auth screens no longer download the QR renderer: **141 → 136 kB**, with
  transfers down 5–6 KB.
- The unused 3D/WebGL stack and four Fontsource packages are gone.
- Backend queries were already batched; no risky rewrites were made.

The platform is faster in the places that were measurably heavy. It is not
dramatically faster across every page: public-page LCP was already dominated by
images and font swap, and the local after-run's timing improvements cannot be
claimed as code wins. The honest next steps are a font-metric/CLS pass, the two
proposed indexes after review, and an authenticated profiling session in an
environment where privileged test accounts are allowed.
