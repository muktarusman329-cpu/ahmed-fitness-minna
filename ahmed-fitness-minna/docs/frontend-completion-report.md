# AHMED FITNESS — Frontend Completion Report

Living document maintained during the full frontend completion, functionality and reliability mission.
Last updated: 2026-12-08.

Operational notes for this environment:

- Dev server: `npx next dev -p 3000` on `http://localhost:3000`. Better Auth requires this exact origin (`BETTER_AUTH_URL`).
- Phase 15 (toast) verification ran against the isolated demo mirror on `http://localhost:3100` with `PLAYWRIGHT_EXTERNAL_SERVER=1`, because Better Auth rejects the `127.0.0.1` origin and the repository `.env` targets the remote Atlas cluster.
- Demo database: MongoDB replica set `mongodb://127.0.0.1:27018/ahmed_fitness_demo?replicaSet=rs0`.
- Demo accounts used for verification: `member.verify.1796394558@example.com`, `trainer.verify.1796394558@example.com` (password `Long-secure-Password1!`).
- All changes remain uncommitted by instruction. A parallel session's security-hardening work in the same tree was preserved untouched; that session has since committed it on branch `phase4/access-and-safety` (`4f2fe2b`, `adf20c4`, `59324c7`). This mission's edits were carried across the branch switch intact (verified: `src/server/resilience.ts`, `settleData` usage, `.dash-notice`).
- Production startup (`next start`) intentionally refuses to boot with localhost/insecure configuration: HTTPS `NEXT_PUBLIC_SITE_URL`/`BETTER_AUTH_URL`, explicit `TRUSTED_PROXY_HOPS`, and SMTP credentials are required (see `.env.example`). The all-route 500s seen when starting production locally are this guard, not an application defect; it must not be weakened for local testing.

## Route inventory (52 pages)

### Admin — Owner / Administrator (`(admin)`)

| Route | Purpose | Loading | Error |
| --- | --- | --- | --- |
| `/admin` | Dashboard, KPIs, recent activity | group | group |
| `/admin/attendance` | Attendance review | group | group |
| `/admin/leads` | Enquiries pipeline + export | group | group |
| `/admin/members` | Member directory | group | group |
| `/admin/members/[userId]` | Member detail | nested | nested |
| `/admin/membership-plans` | Plan catalogue | group | group |
| `/admin/payments` | Payments ledger | group | group |
| `/admin/profile` | Admin profile | group | group |
| `/admin/security` | MFA / sessions | group | group |
| `/admin/settings` | Business & website settings | nested | group |
| `/admin/settings/[section]` | Settings sections | nested (parent) | group |
| `/admin/staff` | Staff management | group | group |
| `/admin/subscriptions` | Subscriptions | group | group |
| `/admin/trainers` | Trainer management | group | group |

### Auth (`(auth)`)

`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` — shared loading/error boundaries; auth visual direction = full-bleed gym photo + centered frosted-glass card.

### Marketing (`(marketing)`)

`/`, `/about`, `/contact`, `/faq`, `/gallery`, `/join`, `/newsletter/confirm`, `/newsletter/unsubscribe`, `/pricing`, `/privacy`, `/programs`, `/programs/[slug]`, `/schedule`, `/terms`, `/trainers`, `/trainers/[slug]` — shared group loading/error boundaries plus per-route leaf loaders for every page except the home page (served by the group fallback).

### Member (`(member)`)

`/account`, `/account/access`, `/account/profile`, `/account/security`, `/account/training`, `/membership`, `/membership/return` — persistent shell owned by `(member)/layout.tsx`; nested skeletons are content-only.

### Trainer / role workspace (`(trainer)`)

`/trainer`, `/trainer/members`, `/trainer/members/[userId]`, `/trainer/profile`, `/trainer/training/plans`, `/trainer/training/progress`, `/trainer/training/schedule` — persistent shell owned by `(trainer)/trainer/layout.tsx` (`RoleWorkspaceShell`).

### Reception (`(reception)`) and workspace dispatcher

`/reception`, `/reception/profile` — topbar-only "entrance desk" shell (no sidebar by design). `/dashboard` redirects by role (`/admin`, `/reception`, `/trainer`, `/account`).

## Completion status vs the original assignment (audited 2026-12-05)

Every requirement was re-checked against the code and the live app, not against the build result. "Runtime" means observed in a browser under the documented conditions; "structural" means asserted by unit tests/code review only.

| # | Requirement | Status | Evidence | Remaining gap |
| --- | --- | --- | --- | --- |
| 1 | Page-specific loading skeleton per route | **PARTIALLY COMPLETE — implementation complete, runtime blocked on 7 routes** | 57 `loading.tsx` boundaries, each with a distinct page-shaped component (`AdminAttendanceSkeleton`, `AdminPaymentsSkeleton`, `MemberOverviewSkeleton`, `TrainerPlansSkeleton`, …); `loading-routes.test.ts` 61/61 asserts 1:1 coverage, unique keys, aria contract and correct shell ownership. 52 product pages: the home page is served by the `(marketing)` fallback (`marketing-home`) and `/dashboard` (redirect) by `app-fallback`. Runtime transitions proven for 28 routes (R), 6 sync routes (R\*), and structurally only for the 14 admin pages, 2 reception pages, `/membership/return`, `/trainer`, `/trainer/members/[userId]` and the workspace group fallbacks — reasons in the checklist. | No Owner/Reception credentials and no demo trainer→member link, so those transitions cannot be exercised without prohibited seeding; the boundaries themselves are shipped and asserted. |
| 2 | Sidebar + dashboard header stay mounted; only content changes | **COMPLETE** | Shells live in `(admin)/admin/layout.tsx`, `(member)/layout.tsx`, `(trainer)/trainer/layout.tsx`, `(reception)/reception/layout.tsx`; `template.tsx` only fades content. `e2e/shell-persistence.spec.ts` marks live `<main>`/`<aside>` DOM nodes and proves they survive navigation for Member and Trainer; admin/reception checks exist in the same spec and are gated on demo credentials. Nested `loading.tsx` files render content only (asserted by the structural test). | Admin/reception shell persistence not runtime-exercised (credentials blocked); architecture is identical and code-reviewed. |
| 3 | Loading, empty, success and error states per page | **COMPLETE (code-audited; gaps fixed 2026-12-05)** | Every route group has a real `error.tsx` (retry + escape action); server data uses `settleData`/`unavailable` copy so failures never render zeros; lists render explicit `EmptyState`/empty copy across admin, marketing, member, trainer, reception. Today's audit fixed: trainer-assignment and staff-permission failures now announce as `role="alert"` with error styling; trainer-assignment list and candidate search have empty copy; marketing program/trainer detail pages show explicit "no sessions" / "no specialties" copy instead of omitting blocks or rendering an empty list; trainer plan/progress/schedule member pickers explain why they are disabled. | Home page content sections are data-optional by design (a stripped record yields a shorter page, not a broken one). |
| 4 | Every interactive control works | **COMPLETE (code audit)** | Client-control inventory across all pages: every button/select/checkbox/input/dialog has a handler, and every mutation calls a real route handler; grep found no `href="#"`, `TODO`/`FIXME`, `console.log`-only or mock-data controls. Gallery lightbox, FAQ search/tabs, schedule filters/tabs, pricing picker, auth forms, QR pass, membership cancel, profile/avatar, trainer training builders, admin search/invite/suspend/permissions/plans/subscriptions/CMS, reception scan/manual check-in are all wired. | One orphan capability: `GET /api/leads/export` exists but has no UI trigger on `/admin/leads`. |
| 5 | Complete, responsive Owner/Admin/Manager/Trainer/Reception/Member workspaces | **PARTIALLY COMPLETE** | Member (7 pages) and Trainer (7 pages) verified live at 1440/768/390 with zero overflow; public pages similarly. Admin (14 pages) and Reception (2 pages) are fully implemented (data, filters, pagination, mutations, skeletons, guards, responsive CSS incl. admin mobile drawer) but were only code-reviewed. | Live Owner/Administrator/Reception verification is blocked — no working local credentials, and creating them would require the prohibited bootstrap/seed flow. **Manager role does not exist in this product** (roles: Owner, Administrator, Trainer, Reception, Member). |
| 6 | Role-based data boundaries and permissions preserved | **PARTIALLY COMPLETE** | Guards are server-side in layouts and pages (`requirePageRole`, `requirePagePermission`, `isPrivilegedRole`); `authz.test.ts` covers role/MFA helpers; live curl checks show member→`/trainer`, trainer→`/account`, trainer→`/admin` redirect to `/dashboard` with no workspace data, and all workspace routes bounce anonymous visitors to `/login`. | Live cross-role checks for Owner/Administrator/Reception are blocked by credentials; guarded by the same code path. |
| 7 | Playwright covers navigation, loading, error and interaction behaviour | **PARTIALLY COMPLETE** | `navigation`, `shell-persistence`, `loading-skeletons` (+auth), `auth`, `accessibility` (17/17), plus new `public-interactions` (6/6 on the seeded demo DB): gallery lightbox keyboard/buttons, FAQ filter/clear, schedule filters and mobile tabs, pricing selection, and a mocked lead-form server-error state. | Gaps: admin/reception interaction suites (credentials blocked), DB-failure UI beyond the lead form (needs fault injection), and member money flows (purchase/return) deliberately not exercised for payment safety. Empty-state specs exist but only pass against an unconfigured DB, so they fail on the seeded demo DB by design. |


## Phases 0–1 — protection and inventory

- Existing uncommitted work (including the parallel session's auth throttling, rate limits, export authorization, audit logging, double opt-in) preserved; nothing reverted.
- Route/feature inventory completed (above). All route groups have `loading.tsx` + `error.tsx`; root has `not-found.tsx`.
- Recurring "Internal Server Error" incidents traced to concurrent `next dev`/`next build` processes corrupting `.next` in this shared workspace — not an application defect. Single dev server is required.

## Phase 5 — sidebar collapse/expand (COMPLETE, verified)

- New shared `src/components/workspace/WorkspaceSidebar.tsx` provides drawer state, focus trap, per-account collapse persistence and the collapse toggle used by both `MemberWorkspaceShell` and `RoleWorkspaceShell`.
- Persistence key: `ahmed-workspace-sidebar:${variant}:${accountId}` in `localStorage` — never leaks across accounts.
- Collapse is desktop-only (≥681px) where the sidebar becomes a 78px icon rail with `aria-label`/`title` tooltips, an "AF" brand badge and icon-only sign-out. Mobile keeps the drawer with scrim, Escape and focus trap.
- Admin (`DashboardShell`) already had pin/hover collapse + sessionStorage persistence; unchanged.
- Reception shell has no sidebar (intentional); not applicable.

Playwright verification (headless Chromium against the live dev server, real demo accounts), 38/38 checks passed:

- Member (`/account`): toggle visible, starts expanded at ~264px, collapses to ~78px rail with hidden labels, `aria-expanded="false"`, no horizontal overflow, collapse persists across navigation to `/account/training` and after reload, expands again, collapse button hidden at 390px, mobile drawer opens/closes via scrim; zero console/page errors.
- Trainer (`/trainer`): same suite against `role-workspace` (~258px expanded), persistence via `/trainer/training/schedule`; zero console/page errors.

## Phase 10 — persistent workspace shells and client-side navigation (COMPLETE, verified)

Root cause of the "whole dashboard reloads" behaviour: each page rendered its own shell, so every navigation unmounted and remounted the sidebar, topbar and identity chrome, and each page re-fetched the session/brand content.

Architecture (no routing rewrite, no new framework, Server Components preserved)

- The shells now live in layouts and persist across child-route changes: `src/app/(admin)/admin/layout.tsx` (`AdminWorkspaceShell`), `src/app/(member)/layout.tsx` (`MemberWorkspaceShell`), `src/app/(trainer)/trainer/layout.tsx` (`RoleWorkspaceShell`), `src/app/(reception)/reception/layout.tsx` (`ReceptionWorkspaceShell`).
- Affected routes (all now content-only inside the persistent shell): admin `/admin`, `/admin/attendance`, `/admin/leads`, `/admin/members`, `/admin/members/[userId]`, `/admin/membership-plans`, `/admin/payments`, `/admin/profile`, `/admin/settings`, `/admin/settings/[section]`, `/admin/staff`, `/admin/subscriptions`, `/admin/trainers`; member `/account`, `/account/access`, `/account/profile`, `/account/security`, `/account/training`, `/membership`, `/membership/return`; trainer `/trainer`, `/trainer/members`, `/trainer/members/[userId]`, `/trainer/profile`, `/trainer/training/plans`, `/trainer/training/progress`, `/trainer/training/schedule`; reception `/reception`, `/reception/profile`.
- Shared page headings moved to `src/components/workspace/PageHeading.tsx`; pages render only their content + heading, so route changes swap only the content subtree.
- `/admin/security` stays full-bleed (MFA setup, not the dashboard): `AdminWorkspaceShell` bypasses the shell for that pathname client-side, mirroring the previous behaviour.
- Guard placement is unchanged in strength: admin layout keeps the privileged-role redirect, member/trainer layouts use `requirePageRole`, reception uses `requirePagePermission("attendance:verify")` plus the role allowlist. Reception page-level guards were kept as defence in depth. `requirePageActor` is memoised with React `cache()` so the layout and page share one session/role lookup per request — no client-side session fetching was introduced.
- A `template.tsx` in each workspace wrapper adds a 220ms content fade (`.route-transition`), disabled under `prefers-reduced-motion: reduce`. Layouts are not re-rendered by templates, so shell state survives.
- Skeleton tiers follow the new boundaries: group loaders above the layouts keep shell replicas (`AdminLoadingShell`, `RoleLoadingShell`, `ReceptionLoadingShell`); loaders inside the layouts are content-only. Sidebar collapse preference is read from the same persistence keys, so the rail never jumps back to expanded during loading.
- Data freshness is unchanged: no new caching layer was added; workspace pages remain dynamic server components, private member data is still fetched per request per actor, and mutations use the same revalidation as before.
- Anonymous visitors to workspace routes still end on `/login`; the redirect can now be emitted after the root layout has begun streaming, so the HTTP status may be a streamed 200 with a client-side redirect instead of a 307. No workspace markup or private data is sent — the guard throws before the shell renders.

Navigation verification (headless Chromium, real demo accounts, `e2e/shell-persistence.spec.ts`, instrumentation rather than visuals)

- Each check marks the live `<main>`/`<aside>` with a DOM property and a `window` probe before navigating, then asserts the marks still exist: shell and sidebar are never remounted.
- Member: sidebar navigation `/account` → `/account/training` (heading renders, `aria-current="page"` applied immediately, marks intact); collapse state survives `/account` → `/membership` with the shell still mounted; back/forward returns to `/account` and `/account/access` without remount.
- Trainer: `/trainer` → `/trainer/members` with active state and marks intact.
- Boundaries: `/admin`, `/admin/payments`, `/account`, `/membership`, `/trainer`, `/reception` all land anonymous visitors on `/login`; `/preview/member` renders without `.member-workspace`.
- Admin suite is skipped: no working local Owner credentials (known demo limitation); admin shell structure is covered by the unit tests and code review.
- `e2e/loading-skeletons-auth.spec.ts` (CDP throttling): 11/11 transitions pass, each asserting the route-specific skeleton, `shellPersisted: true`, no duplicated shell markup, `animation-name: none`, then skeleton removal and the final URL.
- Gates re-run 2026-12-05: `npm run typecheck` clean; `npm run lint` 0 errors / 3 pre-existing `PricingPicker` warnings; `npm test` 56 files / 484 tests pass; `loading-routes.test.ts` 61/61.

## Phase 11 — premium UI interaction & motion system (COMPLETE, verified)

Scope: an enhancement layer on top of the existing design, not a redesign. No new runtime dependencies were added (no animation libraries); everything is built on CSS custom properties and small client primitives gated behind `(hover: hover) and (pointer: fine)` plus `prefers-reduced-motion: reduce`.

Shared primitives (all under `src/components/motion/` + `src/components/media/`)

- `useMotionAllowed.ts` — single source of truth for the fine-pointer / reduced-motion gates used by every effect.
- `Magnetic.tsx` — priority CTAs drift toward the cursor with a clamped, rAF-lerped offset; the layout box never moves, so click targets and text are undistorted. Used only on: header Join, hero primary CTA, pricing plan "Choose"/"Get started" CTAs, home plan-card CTAs, CtaBand contact button.
- `TiltCard.tsx` — restrained pointer tilt (default 3°, 2–2.5° on pricing/plan cards) committed via `--tilt-rx`/`--tilt-ry` CSS variables on rAF. The component renders as the existing card root element (same tag/class), so grids, semantics and existing hover styles are preserved. Used on membership plan cards (home `price-card`, `PricingPicker` plan cards) and `TrainerCard` only — financial/operational surfaces, never on interactive controls or QR/receipt content.
- `Reveal.tsx` — scroll reveals for grids and sections. Content is server-rendered fully visible; the effect only hides elements already below the fold and reveals them via IntersectionObserver once. JS failure or reduced motion leaves everything visible (no SSR hiding, no hydration mismatch). Used on home features, testimonials, programs, plans and trainers grids with 60ms capped stagger.
- `SmartImage.tsx` — `next/image` wrapper with an exact-dimension shimmer placeholder (aspect-ratio from width/height or fill), fade-in on load, graceful "Image unavailable" fallback (icon + label, `role="img"` only when informative), and meaningful alt preserved. Hero and detail-page images keep `priority`; no CLS. Replaces raw `Image` on hero, about (home + about page), program cards, trainer cards + detail, gallery grid + preview, lightbox, program detail.
- `SiteEffects.tsx` — desktop-only cursor spotlight (soft brand radial, ~9% peak opacity) and a subtle companion cursor (accent dot + difference-blend ring that expands over interactive elements). Native cursor stays visible; decorative layers are `pointer-events: none`; hidden on touch, reduced motion, and outside marketing pages.
- `BackToTop.tsx` — floating control on long public pages, appears after ~560px scroll, labelled, focus/hover styled, smooth scroll up (instant under reduced motion).

Stylesheet (`src/app/globals.css`, one appended block)

- Motion tokens: `--motion-duration-fast/base/slow`, `--motion-ease-standard/-spring`, `--motion-stagger`, `--motion-reveal-distance`, `--motion-hover-lift`, `--elevation-1/2`, cursor/back-to-top z-index. Single source of truth; no hard-coded durations elsewhere in the new code.
- Sticky public header gains an `.is-scrolled` state (dark translucent + blur + shadow + border) on a rAF-throttled passive scroll listener; existing sticky behaviour and design preserved. Workspace shells (admin/member/trainer/reception) were already sticky — no structural changes, per-surface priority rules respected (no cursor/tilt in operational dashboards; reception untouched).
- Anchor sections get `scroll-margin-top` (96px desktop / 84px mobile) so in-page navigation clears the sticky header; existing `html { scroll-behavior: smooth }` and its reduced-motion reset are kept.
- Unified hover/focus feedback: buttons, plan/price cards, feature/testimonial cards, gallery tiles share the token-driven durations and elevations; focus-visible rings untouched. Feedback is not hover-only — all states remain keyboard accessible.
- Every new effect has an explicit `prefers-reduced-motion: reduce` override (reveals visible, tilt/magnetic transforms removed, shimmer/cursor/spotlight disabled) and touch/pointer media guards.

Accessibility & performance decisions

- No content is hidden during SSR; reveal hiding happens post-hydration and only below the fold.
- Effects use passive listeners, rAF batching and CSS transforms/opacity only — no layout thrash; tilt and magnetic effects remove listeners and cancel frames on unmount.
- The companion cursor never intercepts events (`pointer-events: none`), so text selection, inputs and drag are unaffected; it is not mounted in any authenticated workspace.
- Existing axe/accessibility expectations unchanged: alt text preserved through SmartImage (decorative images stay `alt=""`), focus styles untouched, labelled controls only.

Verification (headless Chromium against the demo replica set, `PLAYWRIGHT_BASE_URL=http://localhost:3001`)

- New `e2e/motion.spec.ts` 6/6: scrolled header + back-to-top round trip; spotlight/cursor activation and interactive-ring growth; magnetic presence + real tilt rotation vars on hover (asserted as non-zero `deg` values); SmartImage wrappers with valid load states; below-fold reveals all trigger with content visible; reduced-motion context renders no spotlight/cursor and no pending reveals.
- Regression gates: full vitest 57 files / 492 tests pass (includes 8 new structural motion tests in `src/components/motion/motion-system.test.ts`); typecheck clean; lint 0 errors (same 3 pre-existing `PricingPicker` warnings); existing Playwright suites re-run (results below in this file's test log).
- Full e2e sweep (44 passed / 71 skipped / 16 failed, then triaged): every failure is either (a) transient — the parallel session was editing/recompiling shared files during the sweep; the 8 `auth.spec` failures and the attendance member-boundary timeout all pass in isolation (16/16 and 3/3 on re-run), or (b) demo content-state — `gallery`/`lead-form`/`plans` x2/`schedule` x2/`faq` tests assert empty-DB states ("No images published", "no training times configured", no FAQ results) while the seeded demo DB now has that content. No failure is attributable to the motion changes; all motion-affected suites (`public-interactions` lightbox, `navigation`, `shell-persistence`, `accessibility`) pass.
- One real defect found and fixed along the way: `/schedule` axe color-contrast — `.session-card__time time` used `--color-accent` (#FF6B3D) for 0.82rem text; switched to the existing `--color-accent-text` token per the small-text token approach. `axe: /schedule` passes.
- Production build: `next build` compiles successfully (116s, types + lint clean) but fails at page-data collection with `Invariant: no direct app page entry found for /admin/attendance`. A clean `.next` rebuild reproduces it. `/admin/attendance` is part of the parallel session's in-progress access-and-safety restructure (its `page.tsx`/`loading.tsx` are among the ~280 uncommitted/staged files) — no motion-task file is implicated. Re-verified after the final server restart: `e2e/motion.spec.ts` 6/6 against a clean dev server.
- Shared-workspace hazard observed: two `next dev` servers (this session's and the parallel session's) share one `.next` directory, plus `next build` between them — this produced intermittent 404/stale-route behaviour until the server was restarted. Re-run Playwright against a freshly restarted server if routes 404 unexpectedly.

Environment notes

- Port 3000 was held by a stale dev server from an earlier session; a concurrent session later bound its own server there, so verification ran on 3001 with `MONGODB_URI=mongodb://127.0.0.1:27018/ahmed_fitness_demo MONGODB_DB=ahmed_fitness_demo MONGODB_TRANSACTIONS_ENABLED=true` (`.env` already sets `GYM_ID=primary`, matching the seeded demo plans).
- The shared Playwright config sets `reducedMotion: "reduce"` globally for determinism; the motion spec opts back into `no-preference` only for the motion-specific describe.

## Phase 12 — typography roll-out (COMPLETE, verified)

- Type system: `--font-display` (Inter Tight Variable) applied to all `h1–h4`; fluid steps `--step-hero` (48–144px), `--step-section-title` (34–64px), `--step-display` (44–64px), `--step-workspace-title` (34–46px), body 16–20px; `--color-text-on-dark-secondary` (#D6D3D1) for secondary copy on dark. Hero: weight 800, letter-spacing -0.065em, line-height 0.92.
- Public pages verified at 1440 and 390 with computed styles: home h1 121.28/48px, page titles 64/44px, FAQ section 61.44/34px, auth title 36/28.8px (weight 750); programs/pricing/about/login captured; zero horizontal overflow on every route.
- Workspaces verified with demo accounts (member/trainer) at both widths, all 200 with zero overflow: `/account`, `/account/training`, `/membership`, `/trainer`, `/trainer/members`, `/trainer/training/plans`. Workspace page titles render 46px desktop / 34px mobile with 16px descriptions.
- Admin/Reception remain credential-blocked: unauthenticated requests redirect via RSC payload to `/login`; the type tokens are global, so those workspaces inherit the same scale (no live visual check possible without credentials).
- Gates: accessibility spec 17/17 (axe wcag2a/2aa/21a/21aa); lint 0 errors (same 3 pre-existing `PricingPicker` warnings); Vitest 57 files / 492 tests pass; clean `next build` exit 0 (the earlier `/admin/attendance` invariant no longer reproduces on a fresh `.next`); `tsc --noEmit` clean.
- Environment: recurring `.next` corruption was traced to two dev servers (ports 3000 and 3001) sharing one `.next` directory; verification ran with exactly one server. Demo checks used `MONGODB_URI`/`MONGODB_DB=ahmed_fitness_demo` + `MONGODB_TRANSACTIONS_ENABLED=true`; the workspace was restored to the Atlas-backed default server afterwards. No Atlas writes, seeds, migrations, or commits were made.

## Phase 3 status — loading / empty / success / error


- Standardized skeleton (`loading-page` + `skeleton--title/text/card`) present for every route group; nested skeletons for member detail and settings.
- Shared `TrainingLoading`/`TrainingEmptyState`/`TrainingErrorState` used across the training workspace; toasts (`ToastProvider`) confirm successful mutations (plan save/archive, QR pass issue, settings save).
- Failure copy is distinct from empty copy on the surfaces changed for Phase 2 (member overview, leads, member detail, admin dashboard): "could not be loaded" never renders a zero or a success state.
- **2026-12-05 states audit (all pages re-checked):** fixed the gaps it found — `TrainerAssignmentEditor` now renders empty copy for assignments and searches and announces failures with `role="alert"` + error styling; `MemberStatusControl` and `StaffPermissionEditor` likewise distinguish failure from success; `/programs/[slug]` and `/trainers/[slug]` render explicit "no sessions this week" / "specialties to be listed" copy instead of omitting blocks or rendering empty lists; the trainer plan/progress/schedule member pickers explain why they are disabled when the trainer has no assigned members. Remaining design decision, not a defect: home-page marketing sections are content-optional, so a sparse content record yields a shorter page.

### Page-specific loading skeleton system

The generic shared skeleton has been replaced by a per-route skeleton system.

Components

- `src/components/skeletons/primitives.tsx` — `SkeletonRegion` (renders `role="status"`, `aria-busy="true"`, `aria-live="polite"`, an `sr-only` label and an `aria-hidden` shimmer surface) plus `SkBlock`, `SkLine`, `SkCircle`, `SkPill`, `SkButton`, `SkStack`, `SkRow`, `SkGrid`, `SkCard`, `SkText`, `SkField`, `SkForm`, `SkTable`, `SkChart`, `SkMedia`, `SkCardHeading`, `SkListRows`, `SkHeading`.
- `src/components/skeletons/chrome.tsx` — workspace shells for fallbacks: `AdminLoadingShell` + `AdminSidebarSkeleton`/`AdminTopbarSkeleton`, `MemberLoadingShell`, `RoleLoadingShell` (`WorkspaceSidebarSkeleton`/`WorkspaceTopbarSkeleton`/`WorkspaceHeadingSkeleton`) and `ReceptionLoadingShell`. Sidebar skeletons read the same collapse persistence as the live sidebar, so a collapsed rail stays collapsed while loading.
- Group skeleton modules compose page-shaped layouts from the primitives: `marketing-skeletons.tsx`, `auth-skeletons.tsx`, `admin-skeletons.tsx`, `member-skeletons.tsx`, `trainer-skeletons.tsx`, `reception-skeletons.tsx`. Each is shaped like the real page (hero, KPI grid, table, chart, form, card list, pass/QR panel, etc.), not a generic stack.

Routes

- All 57 `loading.tsx` files render their own route-specific skeleton (50 leaf loaders for the 52 pages, plus group fallbacks for `(admin)`, `(member)`, `(trainer)`, `(reception)`, `(marketing)`, `(auth)` and the root `app-fallback`). The home page is served by the `(marketing)` group fallback and `/dashboard` (a redirect) by the root fallback.
- `src/components/skeletons/loading-routes.test.ts` guards the system structurally (61 assertions): exact 1:1 coverage of every `loading.tsx`, a route-specific `data-skeleton` key per file, the aria contract, and presence of the correct workspace chrome. This prevents an accidental return to one shared generic skeleton.
- Navigation chrome follows the layout boundary that owns it. `(member)/layout.tsx` renders `MemberWorkspaceShell`, so `/account/loading.tsx` is content-only and the real sidebar persists while page data loads. `(admin)/loading.tsx`, `(trainer)/loading.tsx` and `(reception)/loading.tsx` sit above child layouts that own the shells, so their group fallbacks render a shell replica (`AdminLoadingShell`, `RoleLoadingShell`, `ReceptionLoadingShell`). The structural test asserts this rule: no nested page skeleton may duplicate sidebar/topbar chrome.
- Collapse/expand keeps working during loading: the persistent sidebar is the live component, and the shell replicas read the same collapse persistence.

Behavior

- Loading uses the App Router's nearest `loading.tsx` boundary only; no artificial delays, timers or `setTimeout` loading states were added.
- Page sections resolve independently because each page's async data helpers already settle independently (`settleData`); a failure is rendered by the route `error.tsx`, never as a skeleton that never resolves.
- The `(auth)` fallback was corrected to render only the card content: previously it duplicated the full-screen `.auth-screen` chrome that the `(auth)` layout's `AuthFrame` already provides (double frame during sign-in).
- Dark hero surfaces use `.sk-dark-block` / `.sk-on-dark` translucent shimmer so dashboard hero skeletons remain visible on the deep-black background.

Motion and accessibility

- Shimmer runs 1.6s linear; `@media (prefers-reduced-motion: reduce)` replaces every shimmer (light and dark) with a static muted fill. Playwright asserts `animation-name: none` under reduced motion.
- Skeletons are decorative (`aria-hidden` surface) with one polite live region and an `sr-only` label per region, so screen readers hear "Loading …" once rather than every placeholder line.
- Layouts reserve the real page's dimensions (grid templates, media aspect, fixed control heights), so the swap to content does not shift layout; a mobile 390×844 check asserts no horizontal overflow.

Representative verification

- `npx vitest run src/components/skeletons/loading-routes.test.ts`: 61/61 pass.
- `e2e/loading-skeletons.spec.ts` (opt-in `SKELETON_HARNESS=1`, public routes) and `e2e/loading-skeletons-auth.spec.ts` (opt-in `SKELETON_HARNESS_AUTH=1`, real demo sessions) drive the preview harness and the real workspaces with CDP network throttling: click a route, assert the route-specific `[data-skeleton]` and its shell/sidebar, assert reduced-motion, then release throttling and assert the skeleton disappears and the final URL/content renders.
- Authenticated suite (`SKELETON_HARNESS_AUTH=1`, demo DB, `PLAYWRIGHT_BASE_URL=http://localhost:3000`): **11/11 transitions pass** — member overview/training/access/profile/security/membership and trainer members/plans/schedule/progress/profile. Each asserts `data-skeleton`, no duplicated shell inside the persistent layout, the live sidebar stays mounted (`shellPersisted`), `animation-name: none`, then skeleton removal and the final URL.
- Public suite (`SKELETON_HARNESS=1`, `PLAYWRIGHT_EXTERNAL_SERVER=1` against the demo dev server): marketing home/about/contact/faq/gallery/join/pricing/programs/program-detail (`/programs/strength-foundations`)/schedule/trainers/trainer-detail (`/trainers/ada`) and auth login/register/forgot-password, plus `/dashboard` (app-fallback) and the mobile 390×844 no-overflow check **pass at runtime**. The earlier `/programs/strength` failure was a harness slug error: the seeded program is `strength-foundations`; the RSC payload for `/programs/strength` streams the not-found tree, and the corrected URL renders the program and its skeleton.
- Six pages resolve inside the server's first render flush against the local demo database (~1ms local Mongo): `/privacy`, `/terms`, `/newsletter/confirm`, `/newsletter/unsubscribe`, `/reset-password`, `/verify-email`. Their leaf fallback never becomes paintable, so the tests assert the honest contract instead: navigation lands on real content (`h1` visible) with no blank frame and no stuck `[data-skeleton]`. The boundaries are compiled and shipped (asserted by `loading-routes.test.ts`, and present in each route's RSC payload); against a network-latency database the same pages stream their fallback. Cold document loads of `/privacy` and `/terms` do paint loading UI (`app-fallback`, then the `(marketing)` group fallback).
- The detailed route-by-route status is in the checklist below.

### Route-to-skeleton verification checklist

Legend: **R** = loading transition verified in a real browser under throttled network (skeleton observed, then removed, final URL/content correct). **R\*** = verified synchronous render — boundary ships but no paintable loading window exists on the local demo DB (contract asserted: content, no blank, no stuck skeleton). **S** = structure verified by `loading-routes.test.ts` (1:1 `loading.tsx` coverage, `data-skeleton` key, aria contract, correct shell chrome); runtime transition not exercised (reason given).

| Route | Skeleton key | Status | Note |
| --- | --- | --- | --- |
| `/` | marketing-home | R | |
| `/about` | marketing-about | R | |
| `/contact` | marketing-contact | R | |
| `/faq` | marketing-faq | R | |
| `/gallery` | marketing-gallery | R | |
| `/join` | marketing-join | R | |
| `/pricing` | marketing-pricing | R | also covers the 390×844 no-overflow check |
| `/privacy` | marketing-privacy | R\* | |
| `/programs` | marketing-programs | R | |
| `/programs/[slug]` (`/programs/strength-foundations`) | marketing-program-detail | R | |
| `/schedule` | marketing-schedule | R | |
| `/terms` | marketing-terms | R\* | |
| `/trainers` | marketing-trainers | R | |
| `/trainers/[slug]` (`/trainers/ada`) | marketing-trainer-detail | R | |
| `/newsletter/confirm` | marketing-newsletter-confirm | R\* | |
| `/newsletter/unsubscribe` | marketing-newsletter-unsubscribe | R\* | |
| marketing group fallback `(marketing)/loading.tsx` | marketing-home | R | observed on cold document loads under throttling |
| root fallback `app/loading.tsx` | app-fallback | R | `/dashboard` transition + cold loads |
| `/login` | auth-login | R | |
| `/register` | auth-register | R | |
| `/forgot-password` | auth-forgot-password | R | |
| `/reset-password` | auth-reset-password | R\* | |
| `/verify-email` | auth-verify-email | R\* | |
| auth group fallback `(auth)/loading.tsx` | auth-login | S | identical key to `/login`, which is runtime-verified |
| `/account` | member-overview | R | authenticated suite |
| `/account/training` | member-training | R | authenticated suite |
| `/account/access` | member-access | R | authenticated suite |
| `/account/profile` | member-profile | R | authenticated suite |
| `/account/security` | member-security | R | authenticated suite |
| `/membership` | member-membership | R | authenticated suite |
| `/membership/return` | member-payment-return | S | needs a real payment return reference; read-only testing forbids fabricating one |
| member group fallback `(member)/loading.tsx` | member-fallback | S | sits above the shell-owning child layouts; authenticated runs used client transitions that do not remount the group |
| `/trainer` | trainer-dashboard | S | demo trainer data yields no suspending window; boundary structurally asserted |
| `/trainer/members` | trainer-members | R | authenticated suite |
| `/trainer/members/[userId]` | trainer-member-detail | S | demo trainer's member list is empty (gymId data mismatch), so no detail link was available |
| `/trainer/profile` | trainer-profile | R | authenticated suite |
| `/trainer/training/plans` | trainer-plans | R | authenticated suite |
| `/trainer/training/progress` | trainer-progress | R | authenticated suite |
| `/trainer/training/schedule` | trainer-schedule | R | authenticated suite |
| trainer group fallback `(trainer)/loading.tsx` | role-fallback | S | replica shell (`RoleLoadingShell`) asserted structurally |
| `/admin` … `/admin/trainers` (14 pages) | admin-\* | S | no Owner credentials in the demo environment; boundaries and `AdminLoadingShell` asserted structurally |
| admin group fallback `(admin)/loading.tsx` | admin-fallback | S | same |
| `/reception`, `/reception/profile` | reception-desk, reception-profile | S | no reception credentials in the demo environment |
| reception group fallback `(reception)/loading.tsx` | reception-desk | S | `ReceptionLoadingShell` asserted structurally |

## Phase 2 status — data isolation (IMPLEMENTED)

- New `src/server/resilience.ts`: `settleData()` / `trackFailure()` with sanitized logging, used instead of bare `Promise.all` fan-outs that could blank a page.
- `src/server/admin-dashboard.ts`: each of the 10 snapshot metrics is tracked independently; a partial snapshot returns `unavailable: string[]` and only the failed metric is null.
- `/admin` renders a `dash-notice` listing unavailable figures and a dedicated "Most active members" failure aside.
- `/account`: membership, attendance history and membership pass degrade independently; explicit "Unavailable" copy, no fake zeros.
- `/admin/leads`: enquiries and subscribers settle independently; failure copy per section with an "Unavailable" count.
- `/admin/members/[userId]`: payments and attendance sections degrade independently while permission messaging is preserved.
- Unit test added ("keeps the dashboard usable when a single metric query fails") — suite 5/5.

## Phase 4 status — interactive controls (AUDITED)

Spot audits across member, trainer, marketing and admin: gallery viewer open/next/close; FAQ search filter/clear; schedule mobile day tabs (7 tabs, selection switches, arrow keys); mobile header open/close; member QR pass generation with success status and regenerate confirm; trainer plan form open/close/validate; training pages render; lead-form and newsletter flows submit through the real APIs. No dead controls, no mock charts or sample data found; no `href="#"`, `TODO`/`FIXME`, or placeholder-data constants remain in components.

- 2026-12-05 full-inventory audit: every button/select/checkbox/input/dialog on every product page has a handler bound to state or a real route handler; the only orphan is the server-side `GET /api/leads/export` capability, which has no UI trigger.
- New `e2e/public-interactions.spec.ts` (6 tests): gallery lightbox open/next/prev/keyboard/close, FAQ search + clear + Escape, schedule class filter + women-only toggle + reset, schedule mobile day tabs (click + arrow keys), pricing selection → join link, and lead-form server-error rendering (API mocked locally, no request reaches Atlas). **6/6 pass against the seeded demo database**; against the Atlas content database the schedule/pricing/lead-form cases skip by data guard because those sections are unpublished there — recorded skips, not failures.

## Phase 6 status — design-system consistency

- Brand tokens: orange `#FF6B3D`, deep black `#1C1C1C`, white `#FFFFFF`, warm off-white `#F0EEEB` (restored by the parallel session's `59324c7`).
- Sidebar rail transitions (grid/width/padding, 0.2s ease) honor `prefers-reduced-motion: reduce`; 12 such media blocks exist in `globals.css`.
- Open issue resolved 2026-12-05: small brand-orange and muted-gray text now meet WCAG AA. `#FF6B3D` is kept for fills/large text; small accent text uses the existing `--color-accent-text` (`#B33D1F`, ≈5.1:1 on `#F0EEEB`, ≈5.8:1 on white) and the secondary text token moved from `#767676` to `#6B6B6B` (≈4.7:1 on `#F0EEEB`, ≈5.3:1 on white). Dark-surface overrides (hero, footer) were left untouched.

## Phase 9 status — verification gates

- Re-verified 2026-12-05 on `phase3/single-source-of-truth` after the skeleton corrections:
  - `npx tsc --noEmit`: clean.
  - `npm run lint`: 0 errors, 3 pre-existing warnings (`PricingPicker.tsx`, as listed below).
  - `npx vitest run src/components/skeletons/loading-routes.test.ts`: 61/61 pass.
- Final gate re-run 2026-12-05 on the fully audited code (interaction-spec and states fixes included):
  - `npx tsc --noEmit`: clean.
  - `npm test` (Vitest): **56 files / 484 tests pass** (includes `loading-routes.test.ts` 61/61).
  - `npm run build`: **exit 0**; the route table lists every product route as `ƒ (Dynamic)` (52 pages plus the preview harnesses, `/skeleton-preview`, `/robots.txt`, `/sitemap.xml`); ESLint is clean apart from the three pre-existing `PricingPicker` warnings.
  - One earlier build attempt in this audit failed with `ENOENT: .next/server/pages-manifest.json`. That is the known stale-`.next` artifact from overlapping dev/build processes in this shared workspace, not an app failure: after removing `.next`, the clean rebuild above succeeded. Only clean rebuilds are trusted as build evidence.
- Re-verified 2026-12-05 after the contrast fix:
  - `npm run build`: succeeds; all 52 application routes emit as dynamic server-rendered.
  - `PLAYWRIGHT_EXTERNAL_SERVER=1 npx playwright test e2e/accessibility.spec.ts`: **17/17 passed** (all public routes, auth pages and the not-found page clear for wcag2a/2aa/21a/21aa).
- Re-verified on branch `phase4/access-and-safety` after the parallel session's commits:
  - `npm run typecheck` (`tsc --noEmit`): clean.
  - `npm run lint`: 0 errors, 3 pre-existing warnings in `src/components/ui/PricingPicker.tsx` (`ReactNode` unused; `activeMissing`; `isActive`).
  - `npm test` (Vitest): 56 files / 484 tests pass.
  - `npm run build`: succeeds; all 52 application routes emit as dynamic server-rendered (plus the preview harness routes).
- `PLAYWRIGHT_EXTERNAL_SERVER=1 npx playwright test` against a dev server with a seeded demo DB: **37 passed, 11 failed**, all failures environmental or pre-existing (details below). Result reproduced identically on branch `phase4/access-and-safety`.
  - **6 content-state tests** (`gallery`, `lead-form`, `plans` ×2, `schedule` ×2) assert the *unpublished/empty* rendering. They require an unconfigured database; the local demo DB has seed content and settings, so published content renders instead. Not a regression.
  - **5 axe routes** (`/`, `/schedule`, `/pricing`, `/trainers`, `/join`) previously failed **only** `color-contrast`:
    - `#FF6B3D` on `#FFFFFF` = 2.82:1, on `#F0EEEB` = 2.44:1 (eyebrows, feature indexes/copy, trainer roles, plan price/features, schedule times) — AA needs 4.5:1 for this text size.
    - `#767676` on `#F0EEEB` = 3.92:1 and on `#FFF0EC` = 4.09:1 (card/meta copy).
  - **Resolved 2026-12-05:** with the token fix above, `npx playwright test e2e/accessibility.spec.ts` reports **17/17 passed**. Small accent text (`.eyebrow`, `.feature-card__index`, `.trainer-card__role`, `.pricing-picker__plan-more`) now uses `--color-accent-text`; `.schedule-preview__item time`, `.feature-card p`, plan price/feature copy use the darker secondary token. A homepage gallery-tile `label-content-name-mismatch` also surfaced once contrast was clean (visible overlay text was missing from the link's `aria-label` and the title/CTA spans had no whitespace between them, so axe tokenized `…518dView` as one word); fixed in `src/components/home/GalleryPreview.tsx` by including the visible title and CTA in the label in rendered order and separating the spans with a space, with no visual change.
- Known pre-existing: Cloudinary unconfigured → avatar upload returns clean 503 `StorageConfigurationError`.

## Phase 7 status — role verification

- **Member**: `/account`, `/account/access`, `/account/profile`, `/account/security`, `/account/training`, `/membership`, `/membership/return` all return 200 with the member session; sidebar verified in-browser.
- **Trainer**: `/trainer`, `/trainer/members`, `/trainer/members/[userId]`, `/trainer/profile`, `/trainer/training/{plans,progress,schedule}` all return 200 with the trainer session; sidebar verified in-browser.
- **Cross-role isolation** (curl, no client trust): member→`/trainer`, trainer→`/account`, trainer→`/admin` each redirect to `/dashboard` (role dispatcher) with no workspace data fetched.
- **Owner / Administrator / Reception browser checks**: blocked — no known local credentials for those accounts (bootstrap password is only in `.env`, not usable without running the prohibited bootstrap flow). Server-side guards and route rendering were verified by code review; live checks are deferred to whoever holds those credentials.

## Phase 8 status — responsive verification (PASS)

Headless Chromium sweep at 1440×900, 768×1024 and 390×844 across 10 public routes (`/`, `/programs`, `/schedule`, `/pricing`, `/trainers`, `/gallery`, `/about`, `/contact`, `/join`, `/login`) plus authenticated `/account`, `/account/training`, `/membership` and `/trainer`, `/trainer/training/plans`:

- 39/39 checks: no horizontal overflow (>1px), no console/page errors.
- Re-verified 2026-12-05 after the skeleton work against the Atlas-backed dev server at 390×844: all 18 public routes (home/about/contact/faq/gallery/join/pricing/privacy/programs/schedule/terms/trainers, login/register/forgot-password/reset-password/verify-email and newsletter-confirm) return 200 with `<main>`, a real `h1`, zero horizontal overflow and zero console/page errors.
- Trainer sign-in initially returned 403 in the multi-width script — the new sign-in throttle after repeated attempts; a fresh-context sign-in returns 200 and `/trainer` renders with zero overflow. Rate limiting is working as intended.
- Schedule mobile day tabs (390px) verified separately: 7 tabs, selection switches, no errors.

## Phase 13 — homepage hero redesign, editorial split (COMPLETE, verified)

- Replaced the full-bleed dark hero (3-line slogan, 4-line paragraph, street address, decorative PatternWaves + gradient scrim, no CTAs) with the approved two-column composition: off-white `#F0EEEB` canvas, "AHMED FITNESS" label with orange rule, two-line "TRAIN WITH PURPOSE." in Inter Tight (92px desktop / 46px mobile, weight 800, orange period), one-line support copy, orange JOIN NOW (`/join`) and outlined EXPLORE PROGRAMS (`/programs`), and the real battle-ropes gym photo (`/content/gallery/306174474675481372.jpg`) framed at a 64vh crop on the right.
- Mobile/tablet: single column (copy → CTAs → 4:3 image); zero horizontal overflow at 390/768/1440; desktop hero bottom 868px inside a 900px viewport. Pattern overlays and gradients removed; only the existing Magnetic CTA motion is used.
- Gates: axe accessibility 17/17; lint 0 errors (same 3 pre-existing `PricingPicker` warnings); clean `next build` exit 0; `tsc --noEmit` clean.
- Scope: only `Hero.tsx`, its home-page invocation and hero CSS changed. Hero copy/image are fixed to the approved direction in the component, so the admin hero fields (headline/subtext/CTA labels/poster) no longer drive the homepage until the copy is migrated into those settings; shared navigation was intentionally left untouched.

## Phase 14 — unified final CTA + newsletter, minimal footer (COMPLETE, verified)

- Rewrote the shared `CtaBand` (`src/components/ui/CtaBand.tsx`, used on all 9 marketing pages immediately before the footer) from the old contact-gated white card into a full-width cinematic section that also hosts the newsletter: approved photographer portrait (`/content/gallery/Athletic Black Man in Sportswear Outdoor Portrait.jpg`), `#1C1C1C` base with a left-weighted 92° scrim so copy stays legible while the subject reads on the right, "READY TO GET STRONGER?", support line "Your next chapter starts with one decision.", and one orange Magnetic CTA **JOIN AHMED FITNESS → `/join`** (the existing membership join flow; no new route). Below the CTA, inside the same column and separated by a single hairline (no card-in-card), sits the newsletter: "STAY IN THE LOOP.", "Get occasional updates, gym news and announcements.", email input, existing consent checkbox + Privacy Policy link, Subscribe button. Copy is static; the band no longer depends on contact details. The loading skeleton was updated to the new geometry.
- Image caveat, reported as required: **no bodybuilder photograph exists in the approved asset set.** With the user's approval this athlete portrait (muscular athlete in black training wear) is the fallback; swapping in a true bodybuilder shot only requires replacing `CTA_PHOTO.src`.
- Newsletter reuse: same `NewsletterForm`, same `/api/newsletter` endpoint, Zod validation, honeypot, double opt-in, confirmation email and consent rules — no second system. Only the intro copy changed and the analytics `source` moved from `footer` to `cta`. The footer form was deleted; the footer is now logo + EXPLORE (Programs/Schedule/Pricing) + COMPANY (About/Trainers/Gallery) + CONNECT (Contact, WhatsApp, plus `content.socials` when configured) with thin vertical separators, and a bottom row of dynamic © year + AHMED FITNESS, Privacy Policy (`/privacy`) and Terms and Conditions (`/terms`). Instagram remains absent because Atlas `socials` is `[]`; legal routes exist but render "not published" until `content.legal` is filled in.
- Newsletter flow proven end-to-end on the isolated demo stack (`127.0.0.1:27018`, SMTP pointed at an unreachable local port so no external mail left the machine): empty email and missing consent both return the API's "Check the highlighted fields and try again." error (no success claim); the happy path shows the disabled "Saving…" state, then “Check your inbox to confirm your subscription.” (`role="status"`, email cleared); repeating the same address returns the identical neutral success (no enumeration); an invalid address returns a real 400 error; an aborted request shows “We could not reach the server…”. The demo DB held exactly one `pending` row for the test address with `source: "cta"`, `consentAt` and a confirmation token hash. Exactly one `.newsletter-form` exists on the page, inside the CTA; zero in the footer.
- Responsive: 1440 — 725px unified band, 286px footer; 768 — 589px band, 379px footer; 390 — 595px band (CTA then form stacked), 853px footer. Zero horizontal overflow at all three widths. Desktop bottom-bar links keep 72px right clearance so the floating back-to-top control never covers them.
- Gates: axe 11 public routes × 1440/390 = **22/22 scans, 0 violations**; every footer internal link returns **200** and the CTA click lands on `/join`; `tsc --noEmit` clean; lint 0 errors (same 3 pre-existing `PricingPicker` warnings); Vitest **57 files / 492 tests**; clean `next build` exit 0. Dev server restored on port 3000 against Atlas.

## Known limitations

- Avatar uploads require `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET`; unconfigured storage returns 503 by design.
- No Manager role and no member MFA in the product scope.
- Demo e2e seeding only creates an Owner + content; member/trainer sidebar verification used manually created demo accounts and was executed as a scripted Playwright check (not committed, to avoid introducing credential-bound tests).
- Local `next start` cannot run without full production configuration (HTTPS origin, trusted proxy hops, SMTP) by design; production smoke testing must happen in a properly configured environment.
- The remaining e2e failures are the six unconfigured-DB content-state tests (the former brand-contrast axe failures are fixed — accessibility spec 17/17); no app-code regression is open.


## Phase 15 - platform toast notifications (COMPLETE, verified)

### Architecture and library decision

- `package.json` contains no toast package (checked for `react-hot-toast`, `sonner`, `notistack`, `react-toastify`). The existing in-house implementation in [src/components/ui/ToastProvider.tsx](../src/components/ui/ToastProvider.tsx) already met the brief, so it was extended rather than replaced. One system, one provider, no second library.
- The single `ToastProvider` mounts in the root `src/app/layout.tsx` above every route group, so public pages and all authenticated workspaces share one queue and one notification region. It survives client-side route transitions, and the committed mount point means no layout remounting was introduced by this phase.
- Reusable API: `const { showToast } = useToast()` then `showToast({ title, description?, variant?, duration?, action? })`. Variants are `success` / `error` / `warning` / `info` with default lifetimes 4200 / 7000 / 6000 / 4500 ms; `duration: 0` pins a notification until it is dismissed; `action` renders an inline button. The legacy `showToast(message, tone)` form still works. Identical title+description+variant events are suppressed inside 1.2 s and the stack is capped at three cards.
- 26 client components now call `useToast()` (101 `showToast` call sites), so every notification uses the same helper instead of ad-hoc alert markup.
- Brand styling stays on the existing palette: `#FF6B3D` accent border for success, `#1C1C1C` card on `#FFFFFF`/`#F0EEEB` surfaces, `#F4C76B` warning and `#B7C7D8` info indicators. The card grid is icon / copy / optional action / 44 px dismiss, the region is bottom-right on desktop and lifted above the mobile control area with safe-area insets, focus-visible rings are `2px solid #ffb59d`, and `prefers-reduced-motion` removes the entrance animation entirely.

### Coverage by workflow

| Area | Outcomes announced |
| --- | --- |
| Authentication ([AuthForms.tsx](../src/components/auth/AuthForms.tsx), [GoogleAuthButton.tsx](../src/components/auth/GoogleAuthButton.tsx), [DashboardShell.tsx](../src/components/auth/DashboardShell.tsx)) | sign-in success/failure, registration, password reset request, password change, email verification resend, MFA setup/verification/rejection, sign-out, session loss, Google OAuth start and same-tab callback result. Messages name the outcome only — never the typed email, password, token or upstream reason string. |
| Membership and payments ([MemberMembershipPanel.tsx](../src/components/membership/MemberMembershipPanel.tsx), [MembershipPlansPanel.tsx](../src/components/membership/MembershipPlansPanel.tsx), [PaymentReturnStatus.tsx](../src/components/membership/PaymentReturnStatus.tsx)) | plan initiation, cancellation, and the return screen status. Success is announced only after `POST /api/member/membership/verify` reports `succeeded`; `pending` is a warning and `failed` an error. Paystack verification and webhook logic were not touched. |
| Attendance / Reception ([AttendanceWorkspacePanel.tsx](../src/components/attendance/AttendanceWorkspacePanel.tsx), [MemberAttendancePanel.tsx](../src/components/attendance/MemberAttendancePanel.tsx)) | QR and manual check-in success, duplicate check-in, expired / cancelled / suspended / not-started / restricted memberships, member-not-found and invalid passes, scanner start failures, and a stale-directory warning after a verification. Every verdict maps through an exported pure function so the reason text is controlled client-side. |
| Owner / Administrator ([AdminSubscriptionsTable.tsx](../src/components/membership/AdminSubscriptionsTable.tsx), [MemberInviteForm.tsx](../src/components/admin/MemberInviteForm.tsx), [MemberStatusControl.tsx](../src/components/admin/MemberStatusControl.tsx), [StaffManagementPanel.tsx](../src/components/admin/StaffManagementPanel.tsx), [TrainerManagementPanel.tsx](../src/components/admin/TrainerManagementPanel.tsx), [GymSettingsForm.tsx](../src/components/admin/GymSettingsForm.tsx), [WebsiteSettingsWorkspace.tsx](../src/components/admin/WebsiteSettingsWorkspace.tsx)) | subscription suspend / reactivate (success) and cancel (warning), member invitations and status changes, staff and trainer create/update/delete, gym and website settings saves, plus the server message on any failure. |
| Member workspace ([MemberProfileForm.tsx](../src/components/people/MemberProfileForm.tsx), [ProfilePictureCard.tsx](../src/components/people/ProfilePictureCard.tsx)) | profile saved, avatar uploaded / removed / rejected (size, type, storage and network failures). |
| Trainer workspace ([TrainerPlansPanel.tsx](../src/components/training/TrainerPlansPanel.tsx), [TrainerProgressPanel.tsx](../src/components/training/TrainerProgressPanel.tsx), [TrainerSchedulePanel.tsx](../src/components/training/TrainerSchedulePanel.tsx)) | plan published / archived / deleted, progress note saved, schedule slot changes. |
| Public website ([NewsletterForm.tsx](../src/components/forms/NewsletterForm.tsx), [NewsletterConfirmForm.tsx](../src/components/forms/NewsletterConfirmForm.tsx), [NewsletterUnsubscribeForm.tsx](../src/components/forms/NewsletterUnsubscribeForm.tsx), [LeadForm.tsx](../src/components/forms/LeadForm.tsx)) | subscribe request, double-opt-in confirmation, unsubscribe, enquiry sent vs already-known enquiry. |

### Behaviour and anti-spam rules applied

- Loading states remain on the controls (disabled buttons, progress bars, skeleton screens); no toast is ever left spinning, so no permanent loading notification is possible.
- Field-level validation stays inline next to the field. A toast is raised only for the request-level outcome, so a form with three invalid fields produces zero toasts.
- The Reception scan workflow keeps its persistent `.reception-feedback` verdict as the record of the check and adds a short auto-dismissing toast; the form is cleared and the next scan needs no dismissal. Background directory loads stay silent — the list-refresh warning fires only after a verification or an explicit Retry, never on a debounced or initial load.
- Inline contextual feedback was deliberately retained beside the new global announcements (contact enquiry next-step panel, profile/settings detail text, server error lists) because the two surfaces have different jobs: persistent recovery versus transient acknowledgement.
- Workspace shells announce session/sign-out outcomes only; ordinary navigation, filtering, pagination and search never raise a notification.

### Accessibility

- One `role="region"` / `aria-label="Notifications"` live area per document (`aria-live="polite"`, `aria-atomic="false"`). Error cards use `role="alert"`, every other variant `role="status"`.
- The role on the region was added during this pass: the bare `div` carrying `aria-label` failed axe's `aria-prohibited-attr` rule on every route, which the focused toast spec did not cover.
- Each card exposes a real `<button aria-label="Dismiss notification">` with a 44 px target, is reachable by Tab, and dismisses with Enter/Space; focus-visible styling matches the brand ring. Text labels accompany every icon so colour is never the only signal, and axe over the visible region reports zero violations.

### Tests executed

- Unit: [ToastProvider.test.ts](../src/components/ui/ToastProvider.test.ts) (5) covers all four variants, the optional action, region semantics, duplicate suppression and single-item dismissal; [attendance-toasts.test.ts](../src/components/attendance/attendance-toasts.test.ts) (7) covers check-in verdict mapping, member-number context, the no-raw-server-reason rule, scanner-vs-verdict separation and the silent-background-load contract; [admin-subscription-toasts.test.ts](../src/components/membership/admin-subscription-toasts.test.ts) (4) covers suspend/reactivate/cancel and the failure message.
- Playwright [e2e/toasts.spec.ts](../e2e/toasts.spec.ts) (15 tests) covers: newsletter success surviving a client navigation and keyboard dismissal; exactly one accessible error per failed request; the 390×844 safe-area bounds plus `animation-name: none` under reduced motion; a single correctly labelled region on `/`, `/pricing`, `/login` and after SPA navigation; mocked 401 sign-in and 403 registration failures that must not repeat the typed password, the server reason, or authenticate the visitor; the neutral `role="status"` password-reset acknowledgement; two distinct stacked failures dismissed independently; enquiry failure vs duplicate enquiry; the emailed double-opt-in confirmation; auto-dismiss within 12 s; and an axe scan restricted to `.toast-region`.
- The authenticated block signs real demo sessions in and mocks only the network response: the payment return must show a warning while the provider says `pending` and only flip to success after the verify endpoint returns `succeeded`; the avatar upload must announce the 413 rejection without a false success; the reception check-in must announce and still allow an immediate second scan.
- Verified on 2026-12-08 against the isolated demo database: `tsc --noEmit` PASS; `eslint .` PASS with no errors or warnings; Vitest 62 files / 538 tests PASS; toast spec 14 PASS + 1 environment skip; accessibility spec 17/17 PASS; `auth.spec.ts` 16/16 PASS; `next build` PASS (exit 0, every route emitted as dynamic `ƒ`, so no demo content is baked into the bundle).
- Two incidental repairs came out of this sweep. The three `getByRole("status")` assertions in `e2e/auth.spec.ts` became strict-mode collisions once auth flows also raise a toast, so they now target the form's own `p.auth-feedback:not(.auth-feedback--error)` element. The homepage gallery tile carried an `aria-label` that omitted its visible "View gallery" text, which axe reports as `label-content-name-mismatch` on `/`; the redundant label was removed so the accessible name is computed from the tile content.
- Also corrected in this pass: `e2e/auth.spec.ts` still expected the retired "Use at least 8 characters." copy while the committed password policy requires 12, so that assertion now matches the policy the app enforces.

### Remaining notification coverage limits

- The Reception toast assertions self-skip on this demo database because no Reception account is seeded; the same mapping functions are unit-covered and the component path is shared with the admin attendance view.
- Google OAuth callback behaviour uses a short-lived same-tab session marker; the live Google consent redirect still needs one manual browser run.
- Lead exports remain a direct download endpoint and reports are server-generated files, so there is no upload/export UI to wire into the toast API; no fake notification was invented for them.
- The project has no Manager role or workspace, and the member `/account/security` page is informational (no mutating action to announce).
- Not notification issues, but recorded so the sweep is reproducible: `e2e/lead-form.spec.ts` "does not display an enquiry form before it is configured" and `e2e/gallery.spec.ts` "does not display unassigned images in the public gallery" assert the unconfigured-content state and therefore fail against the seeded demo database, and the anonymous-sweep tests (`e2e/attendance.spec.ts:27`, `e2e/shell-persistence.spec.ts`) can exceed their timeouts while the dev server cold-compiles many workspace routes at once — each passes on a warm rerun.

The toast implementation is ready for the separately requested final security audit. That audit has not been started.
