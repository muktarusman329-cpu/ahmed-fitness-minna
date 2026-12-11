# Design system

The UI is one global stylesheet, `src/app/globals.css`, plus the primitives in
`src/components/ui`. There is no Tailwind, no CSS-in-JS and no third-party component
library; nothing should be added without an explicit migration plan.

## Brand tokens

Defined once in `:root` at the top of `globals.css` and referenced everywhere.

| Role | Token | Value |
| --- | --- | --- |
| Primary action, highlight | `--color-accent` → `--brand-red` | `#e02020` |
| Hover / pressed | `--brand-red-hover`, `--brand-red-pressed` | `#c81c1c`, `#b31515` |
| Text on red tint | `--color-accent-text` | `#b31515` |
| Red tint, red hairline | `--color-accent-soft`, `--color-accent-border` | `rgba(224,32,32,.10)`, `rgba(224,32,32,.35)` |
| Ink | `--color-dark` | `#0a0a0a` |
| Surfaces | `--color-white`, `--color-off-white`, `--color-muted-bg` | `#fff`, `#f3f3f3`, `#ededed` |
| Hairline | `--color-border`, `--color-border-strong`, `--color-border-inset` | `#e3e3e3`, `#bdbdbd`, `#d4d4d4` |
| Radius | `--radius-small`, `--radius-base`/`--radius-card`, `--radius-control`, `--radius-pill` | `2px`, `4px`, `6px`, `999px` |
| Spacing | `--space-*` on an 8px base | `--space-8: 8px` … |
| Type scale | `--step-display`, `--step-h1`…`--step-h4`, `--step-body`, `--step-small`, `--step-eyebrow` | fluid `clamp()` |
| Fonts | `--font-display` (Sora), `--font-primary` (Manrope), `--font-accent` (Space Mono) | |

Status colours (success `#15552b`, pending `#684400`, failed `#7f2222`) exist only as
literal values in `.people-status`, `.badge--*` and `.toast--*`; the palette has no green
or amber hue, so red carries both brand and positive emphasis.

Panel corners are the one place the app is not yet on a scale: workspace shells carry per-surface
radii between 8px and 16px (`12px` and `14px` most often), and those are deliberate — they belong
to the workspace, not to a primitive. Anything that reads as a pill (badge, avatar, status chip,
dot) uses `--radius-pill` rather than a literal, so a future pass on panel radii has one variable to
change.

Any text on a brand-red fill is white. `#0a0a0a` on `--brand-red` measures 4.14:1, below the AA
text minimum, while `#fff` reaches 4.83:1 — so `.btn--primary`, `.auth-submit`,
`.cms-btn--primary`, `.training-btn--primary`, `.faq-searchable__category-btn.is-active`,
`.demo-banner strong` and `.pricing-plans__ribbon` all set a white label, and their hover/active
fills step darker (`--brand-red-hover` 5.78:1, `--brand-red-pressed` 6.4:1) instead of lighter.
`src/config/theme.ts` asserts the same rule for the theme (`White text on the signature red
button`). A new red surface must not lighten its fill on hover, and must not put ink on red.

## Components

Import from `@/components/ui/*`. Feature code must not re-declare these patterns.

| Component | Props that matter | Notes |
| --- | --- | --- |
| `Button` | `variant` `primary\|secondary\|ghost\|accent\|danger\|link`, `size` `default\|large\|compact\|icon`, `fullWidth`, `loading`, `icon`, `iconRight` | Renders `.btn .btn--*`; `loading` sets `disabled` + `aria-busy` + the shared `.spin`. `link` is the underline text action, `icon` the 44px square control. Never add `className="btn btn--…"`. |
| `ButtonLink` | same `variant`/`size`/`fullWidth`, `href`, `newTab` | Shares `buttonClasses()` with `Button`; external/mailto/tel get `rel` handling. |
| `Field` | `id`, `label`, `hint`, `error`, `counter`, `required`, `optional` | Owns `<label htmlFor>` and the `-hint`/`-error` nodes, and binds `aria-invalid` + `aria-describedby` onto the control child (matched by the field id or the `ui-control` class), so a control cannot be left unwired. A control that already declares its own `error`/`hint`/`describedBy` keeps them — Field passes the union, and renders a message the control names even when Field was not given one, so `<id>-error` never points at nothing. `fieldIds()` / `fieldDescribedBy()` are exported for controls that must render their own wrapper. |
| `TextInput`, `Textarea`, `Select` | `id`, `error`, `hint`, `describedBy`, plus native props (incl. `ref`) | Always `.ui-control`; `error` sets `aria-invalid` and points `aria-describedby` at `<id>-error`, which the wrapping `Field` renders. Outside a `Field`, the surface must render that id itself (see `components/auth`). |
| `Tabs` | `tabs[{id,label,content,className?,disabled?}]`, `value`, `onChange`, `ariaLabel`, `idPrefix`, `tabsClassName`, `tabClassName`, `activeClassName` | Roving tabindex, Arrow/Home/End, `aria-selected` + `aria-controls` + one `role="tabpanel"`. Surfaces that already own their skin pass their class names so existing CSS keeps matching. |
| `Dialog` | `open`, `onOpenChange`, `title`, `description?`, `children`, `className`, `backdropDismiss` | Native `<dialog>` + `showModal()`; locks body scroll, restores focus, wires `aria-labelledby`/`describedby`. |
| `Table` | `label`, `variant` `admin\|reception\|member` | Wraps the region (`role="region"`, `tabIndex=0`) around the existing `.people-table`, `.reception-table`, `.member-portal-table` skins; `Th` adds `scope="col"` and `aria-sort`. |
| `EmptyState` | `title`, `body?`, `action?`, `icon`, `size` `page\|compact`, `variant` `card\|inset\|plain`, `align` `start\|center`, `tone` `neutral\|accent\|warning`, `headingLevel` | Heading level is a prop so panels stay in the document outline. `inset` is for panels that already carry a border, `plain` for inline notes. |
| `Feedback` | `tone` `success\|error\|warning\|info`, `icon` | `role="alert"` for errors, `role="status"` otherwise. Use `useToast()` for transient messages, `Feedback` for inline ones. |
| `Badge` | `tone` incl. domain aliases `active\|pending\|expired\|suspended` | Pill vocabulary shared with `.people-status`. |
| `UserAvatar` | `name`, `image`, `altText`, `size` `sm\|md\|lg` | Initials fallback; `size` is a fallback, a surface class always wins. |
| `SmartImage` (`components/media`) | `next/image` props + `wrapperClassName` | Shimmer placeholder, fade-in, error fallback. Prefer over raw `<img>`. |
| `Icons` (`ui/Icons`) | each glyph takes `size` (`micro\|caption\|control\|nav\|feature\|display\|hero` or a number), `className`, any SVG prop | The whole app's icon vocabulary; see Iconography below. |
| `Logo`, `LogoMark` (`ui/Logo`) | `brand`, `surface` `dark\|light`, `priority`, `className` | Both resolve CMS brand fields; see Brand assets below. |

Cookie-authenticated private images stay raw `<img>` with an
`eslint-disable-next-line @next/next/no-img-element` comment and a reason; the Next
optimizer cannot forward the session cookie.

## Iconography

There is no icon package and none should be added. `src/components/ui/Icons.tsx` holds the
vocabulary: ~56 glyphs on one 24×24 grid, `fill="none"`, `stroke="currentColor"`,
`strokeWidth={2}`, round caps and joins. Because the stroke inherits `currentColor`, an icon
always matches its label's colour, so a wrapper never needs a `color` override to "fix" a glyph.

```tsx
import { UsersIcon, StatusIcon } from "@/components/ui/Icons";

<UsersIcon size="nav" />
<StatusIcon tone="success" size="control" />
```

| Step | px | Use |
| --- | --- | --- |
| `micro` | 14 | inside 11–12px label rows (chevrons in a nav index, sort carets) |
| `caption` | 16 | beside `--step-small` copy: meta chips, hints, counters, toast dismiss |
| `control` | 18 | inside a `.btn`, a compact toolbar control, a KPI tile |
| `nav` | 20 | sidebar and drawer navigation rows |
| `feature` | 24 | default; card icons, empty-state marks, hamburger/close chrome |
| `display` | 32 | a status tile that carries the icon alone |
| `hero` | 48 | large empty/error illustrations in a panel |

A bare `size={19}` is drift, and so is `size={20}`: the number reads as "this surface wanted its own
size", so the next one copies the literal instead of the step. `npm run design:audit` fails on any
numeric `size` on an `*Icon`/`*Glyph` component (`icon-size-off-scale`, budget 0) and on a hand-rolled
`<svg>` outside the four drawings that are not icons (`inline-svg-outside-icons`, budget 0):
`ui/Icons.tsx`, the analytics plot, the Google mark and the image-load fallback. Where one
component's markup is reused at two densities (`.dash-stat-strip` reuses the metric tile at 16px),
the denser surface rescales it in CSS — that is the only remaining reason a `…__icon svg { width }`
rule should exist, and it never restates `fill` or `stroke-*`.

Every glyph renders `aria-hidden="true"` and `focusable="false"`, so an icon never needs a manual
`aria-hidden`. An icon-only control must instead carry its own name: `aria-label` on the button,
or visible text. `StatusIcon` is the single way to draw a success/error/warning/info mark —
`Feedback`, `ToastProvider` and the settings surfaces all route through it, which is why a new
tone is added to `STATUS_ICONS` rather than to a component's local map.

`ICON_REGISTRY` maps the kebab-case names the CMS and the gallery use (`"calendar-check"`,
`"shield-check"`, `"chart-line"`) to those components; a new glyph goes in there, in
`ICON_SIZES` terms, and appears in the `/ui-gallery` icon grid automatically.

Semantic anchors in the workspaces (not mandates elsewhere, but do not contradict them inside the
surface named): overview `layout-grid`, members `users`, member detail `user`, attendance
`calendar-check`, check-in confirm `check-circle`, payments/subscriptions `credit-card`,
plans `clipboard-list`, schedule `calendar`, progress `chart-line`, settings `settings` (gear),
notifications `bell`, security `shield-check` / `lock`, profile `user`, sign-out `log-out`,
entrance/gym `building`. Emoji are never interface icons, and an icon is decoration only when it
repeats a visible label — never the sole carrier of an action.

A typographic character is never an interface mark either. `→`, `←`, `×` and `+` all have a glyph in
this module (`ArrowRightIcon`, `ArrowLeftIcon`, `CloseIcon`, `PlusIcon`), so a link row's trailing
affordance, a dismiss control and an "assign/upload" tile draw from the registry at `micro` or
`caption` instead of pasting a character. A text arrow is sized by the font and shaped by whichever
family the surface uses, so the same "next" affordance lands at four different weights across the
dashboards; a stroked one is the same mark everywhere and picks up the row's colour for free. Keep
the wrapper `<span>` where the surface animates or offsets the affordance (`.dash-shortcut__arrow`,
`.cms-category__arrow`, `.auth-screen__back span`) and put the icon inside it, so the hover transform
and the row colour still apply; only the span's now-inert `font-size` leaves the stylesheet. The
exception is a character that is genuinely typographic: a `•`/`✓` inside a bulleted list, an ellipsis
in copy ("Please wait…"), or a mathematical sign in a value. Those stay text.

`Table`'s `Th` is the in-repo example: the sort cue is `ArrowDownIcon` / `ArrowUpIcon` /
`ArrowUpDownIcon` at `micro`, so a sorted column and an unsorted one differ by the mark, not by the
font's arrow metrics. The `e2e/brand-identity.spec.ts` pass asserts that no rendered glyph leaves the
ladder and that every icon-only control on the four workspaces, `/login` and `/ui-gallery` has a name.

## Typography roles

Fonts stay: **Sora** (`--font-display`) for headings, **Manrope** (`--font-primary`) for UI and
body, **Space Mono** (`--font-accent`) for the small machine-facing details. They load through
`next/font/google` in `src/app/fonts.ts`, so the families are only ever referenced through the
three CSS variables.

`globals.css` defines a role layer on top of the scale — a new surface sets a role, not a font
stack. Each role has a family/weight/tracking (and leading where it matters):

| Role | Tokens | Resolves to |
| --- | --- | --- |
| Display heading | `--type-display-family/-weight/-tracking/-leading` | Sora 700, `-0.04em`, 1.02 |
| Page title (`h1`) | `--type-page-title-*` | Sora 700, `-0.04em` |
| Section title (`h2`) | `--type-section-title-*` | Sora 700, `-0.03em` |
| Subheading (`h3`) | `--type-subheading-*` | Sora 600, `-0.02em` |
| Card heading (`h4`) | `--type-card-heading-*` | Sora 600, `-0.015em` |
| Body | `--type-body-family/-weight/-leading` | Manrope 400, 1.6 |
| Supporting copy (hints, subtext) | `--type-supporting-family/-weight` | Manrope 400 |
| Button label | `--type-button-family/-weight/-tracking` | Manrope 600, `0` |
| Navigation label | `--type-nav-family/-weight` | Manrope 600 |
| Eyebrow / kicker label | `--type-label-family/-tracking` | Space Mono, `0.12em` |
| Metric label | `--type-metric-family/-tracking` | Space Mono, `0.02em` |
| Sequence index | `--type-index-family/-tracking` | Space Mono, `0.04em` |
| Code / reference string | `--type-code-family` | Space Mono (OTPs, backup codes, member refs) |
| Numerals | `--type-numerals` | `tabular-nums` |

Sizes come from the fluid scale only: `--step-display` (44–64px), `--step-h1` (56–72),
`--step-h2` (40–52), `--step-h3` (24–32), `--step-h4` (18–22), `--step-body-lg` (16–20),
`--step-body` (16–17), `--step-small` (13–14), `--step-eyebrow` (11–12),
`--step-section-title`, `--step-workspace-title`. A one-off `font-size: 0.83rem` is legacy; new
rules pick a step, and `rem` literals are only acceptable where a component must not scale with
the viewport (dense CMS grids).

Money, counts, dates and table cells set `font-variant-numeric: var(--type-numerals)` so columns
stay aligned and two amounts can be compared digit by digit; the group at the end of
`globals.css` ("Typography roles — numerals, captions, accents") lists the surfaces, and a new
financial or statistical surface is added there rather than restating the property.

One measured limitation, left alone on purpose: Manrope draws `₦` with its two horizontal bars
overhanging the glyph box, so in a tight display value (`₦1,050,000` at `-0.045em`) the bars touch
the first digit. Rendering the same string at `0em` and `+0.02em` shows the same contact — it is the
glyph, not the tracking, so no amount of letter-spacing tuning fixes it and Space Mono cannot help
(it has no `₦` at all; the browser falls back for that one character). Every displayed amount now
goes through the single `formatNaira` in `src/lib/format.ts` — the seven copies of
`new Intl.NumberFormat("en-NG", …)` that used to sit in admin, member and membership components are
gone — so if this ever needs to change, the fix is one line there, not a stylesheet rule. It was not
changed here: a thin space after the symbol survives a copy-paste into a bank reference or a
spreadsheet as an invisible character that stops `12,500` parsing as a number, and some screen
readers treat it as a pause between the symbol and the figure. The collision is cosmetic; the paste
risk is not.

Uppercase is a role, not a style: only the eyebrow/kicker/label vocabulary is transformed, and it
is the only place `--type-label-tracking` may appear. Do not add letter-spacing to body copy, and
do not raise a heading above 700 to make it feel important.

## Brand assets

| Asset | Role | Where it is used |
| --- | --- | --- |
| `public/content/logo-full.png` | white horizontal LAMAR lockup, dark surfaces | `gym.config.ts` → `brand.logo` |
| `public/content/brand/lamar-logo-dark.png` | dark-ink lockup for light surfaces | `gym.config.ts` → `brand.logoOnLight`, read by `Logo surface="light"` |
| `public/content/brand/lamar-mark.png` | standalone LF symbol for compact dark tiles | `LogoMark` fallback via `BUNDLED_MARK` in `ui/Logo` |
| `public/content/logo.png` | square monogram: favicon, metadata, light tiles | `brand.favicon` |

`Logo` and `LogoMark` read the config/CMS brand fields (`brand.logo`, `brand.logoOnLight`,
`brand.favicon`) and never a literal path: an owner who uploads a new logo in the settings
workspace must see it in the header, the workspaces, the collapsed sidebar tile and the browser
tab. `LogoMark` only falls back to the bundled symbol when the configured logo is a wordmark
(ratio ≥ 2), because a wide lockup in a 34px square is unreadable. Nothing may hardcode a brand
file into a component, and the official mark must not be redrawn, recoloured or restretched — a
proposed change to the mark itself goes out for review first.

What this audit closed, and what it deliberately left for the brand owner:

- **Closed — PWA manifest.** `src/app/manifest.ts` is a thin route over `buildManifest` in
  `src/lib/manifest.ts`, so `name`, `short_name`, `description`, `theme_color` and
  `background_color` come from the configured brand and palette, never from a constant.
  `public/icons/icon-192.png` and `public/icons/icon-512.png` are uniform resamples of
  `public/content/logo.png`: no redrawn mark, no stretched pixels (the 512 file is byte-for-byte
  the source raster). That source is a square whose mark fills the central 61% of the canvas, so
  it already sits inside the maskable safe zone and is declared for both `any` and `maskable`.
  `layout.tsx` derives `themeColor` from the same palette through `generateViewport`.
  `e2e/brand-identity.spec.ts` asserts the head links a manifest, that every icon the manifest
  declares is actually served as a PNG, and that the tab icon and Apple touch icon are the one
  configured `brand.favicon`.
- **Closed — brand files are tracked.** `public/content/brand/lamar-mark.png` and
  `lamar-logo-dark.png` were untracked while `Logo.tsx` fell back to the mark in committed source,
  so a fresh clone rendered a broken compact mark. Both are now in Git, so the fallback and the
  light-surface lockup resolve on a clean checkout. `lamar-logo-dark.png` is wired through
  `gym.config.ts` → `brand.logoOnLight` and read by `Logo surface="light"`; the demo seed sets that
  field to `null`, which is what made it look unreferenced.
- **Open — no social sharing image.** `pageMetadata` already emits `openGraph` and `twitter` cards
  on every marketing route from `seo.ogImage`, so the metadata side is done. What is missing is
  the artwork: the only file the seed points at is a 1792×1024 SAMPLE render, while
  `pageMetadata` declares `1200×630` whatever the field holds. A 1200×630 sharing image is an
  original brand asset, not something to synthesise by cropping the lockup.
- `logo-full.png` (504 KB) and `lamar-logo-dark.png` (449 KB) are heavy originals. They go through
  `next/image`, so transfer cost is bounded, but a WebP source pass is worth scheduling. Turning
  either PNG into an SVG would not produce a genuine vector logo — the vector artwork has to come
  from whoever owns the original file.
- `public/content/gallery` and `public/content/trainers` hold six byte-identical image pairs
  (12 files, 6 redundant copies, two of them under different names:
  `gallery/830069775083351856.jpg` = `trainers/amarachi.jpg`, and
  `gallery/Athletic Black Man in Sportswear Outdoor Portrait.jpg` = `trainers/tunde.jpg`), eight
  files that still carry EXIF, and several names with spaces, emoji and non-Latin characters
  (`Alireza Aghaei _ _🔸 [ Cozy Café] 🔸 ⬘ طراحی و….jpg`). They are seed/demo content that persisted
  database rows may point at, so they were listed rather than deleted — see
  `docs/brand-cleanup-and-performance-report.md`.

## Rules

1. Interactive elements come from `ui/`. Raw `<button>`, `<input>`, `<select>`,
   `<textarea>`, `<dialog>` belong in `src/components/ui/**`,
   `src/components/media/**` and `src/components/skeletons/**` only.
2. A visible state is a prop, not a class string in a page. New variants go into the
   primitive and this file. `className="btn--large"` is the same violation as
   `className="btn btn--large"`; `size="large"` emits that class. A surface namespace
   (`training-btn--compact`, `cms-btn--primary`) is a skin, not a primitive modifier.
3. Style with tokens. Hard-coded colours are limited to the status hues above and to
   per-workspace namespaces (`--role-*`, `--cms-*`, `--member-*`).
   `npm run design:audit` ratchets the literal count so it can only fall. Do not "tokenise" a
   literal by matching its value alone: those workspace tokens are redefined under
   `.reception-shell`, `.reception-desk__intro`, `.cms-settings` and `.member-workspace`, so
   swapping a literal for one of them changes the pixels inside that workspace. Only a token with
   a single `:root` definition is a safe substitution, and it still has to describe the role
   (`--color-border-inset` for the dashed inset panels, never a text token on a border).
4. Every control needs a programmatic label; every error needs `aria-invalid` plus a
   described-by id. `Field` does the second half for its control child; a control outside a
   `Field` (or nested inside a wrapper element) must receive `error`/`hint` itself.
5. Scrollable regions (`Table`, lightboxes, galleries) need `role="region"`, an
   `aria-label` and `tabIndex={0}`.
6. Motion respects `prefers-reduced-motion` (`.spin` is the reference implementation).
7. Primitive styles are a fallback layer. `:where(.field) …`, `:where(.feedback*)`,
   `:where(.user-avatar--*)` and `:where(.dialog*)` carry zero specificity so a surface
   that already owns the look (`.auth-input`, `.cms-input`, `.auth-feedback`) still wins.
   Raise specificity in a surface rule; never add `!important`.
8. Icons come from `ui/Icons` at an `ICON_SIZES` step, and a control that shows only an icon
   supplies its own `aria-label`. No second icon set, no inline `<svg>` outside the allowlist,
   no `→`/`×`/`+` character standing in for a glyph that already exists in the module, and no CSS
   block that restates `fill`/`stroke-*` on `…__icon svg` — the contract lives in the
   component. Both ratchets sit in `npm run design:audit` at 0.
9. Text sets a typography role (`--type-*`) and a scale step (`--step-*`) rather than a family,
   weight or size literal, and a numeric surface sets `font-variant-numeric: var(--type-numerals)`.

Accepted exceptions to rule 1, each still needing a label and the documented ids:
`type="hidden"` payloads, the `aria-hidden` honeypot `website` inputs in `LeadForm` and
`NewsletterForm` (`tabIndex={-1}`, never a real control), `type="file"` pickers driven by a
styled control — `ProfilePictureCard` wraps its input in a `<label>` that carries the `.btn`
chrome and a clipped-but-focusable input, so keyboard users can still reach the picker; the CMS
panels drive theirs from `.cms-link-button` — checkboxes and radios inside their labelling
`<label>`, the combobox/listbox pair in `GlobalSearch` and its `admin-search__option` results,
the six single-character OTP inputs, full-surface dismiss scrims, carousel indicator dots, and
the fixed-position controls that own their own geometry (`BackToTop`, the attendance camera
overlay, the gallery tile and lightbox chrome) where the shared min-height and hover-lift would
move the artwork. Three auth controls stay raw too: `.auth-oauth-button` submits a native POST to
the OAuth endpoint, `.auth-password-toggle` sits absolutely inside its `.auth-field` — the
same toggle `AdminSecuritySettings` renders for its own password fields, so both files are
listed as exceptions rather than one drifting from the other — and `.auth-choice` is the
student-account checkbox on the details step, a native `input[type=checkbox]` inside the `<label>`
that names it, which the shared field primitives do not offer.
The dashboard navigation chrome is in the same geometry-owning family — `admin-sidebar__scrim`,
`admin-sidebar__mobile-close`, `admin-topbar__menu`, `admin-topbar__collapse`, the
`__scrim` / `__menu` pair in `RoleWorkspaceShell` and `MemberWorkspaceShell`, and the
`__close` / `__signout` / `__collapse` controls in `WorkspaceSidebar`. They keep `type="button"`,
an `aria-label` and their `aria-expanded` / `aria-pressed` / focus-ref wiring; moving them onto
`Button` would add the shared min-height and hover-lift to absolutely positioned topbar controls,
so it needs a per-viewport visual check first, not a blind swap.

An action inside a `Feedback` message is a `Button variant="link"`;
`:where(.feedback__text) .btn--link` drops it back to text size and inherits the tone colour.
Transient messages go through `useToast()` only — never a hand-rolled timeout div.

Breakpoints in use: 1100, 900, 800, 760, 720, 700, 680, 620, 560, 520, 480, 420.

## Verification

`design.qa.yaml` drives the design-review skills. `/ui-gallery` renders every primitive in every
variant and is covered by `src/components/ui/primitives.test.tsx` (markup, roles, class contracts)
and `e2e/design-system.spec.ts` (keyboard, dialog, toast, and 375–1920px overflow). The brand sheet
above it is covered by `src/app/ui-gallery/brand-sheet.test.tsx` (every CMS asset path reaches the
`next/image` src, every registry glyph is drawn, every typography role is listed) and
`e2e/brand-identity.spec.ts`, which signs into the four workspaces and asserts that no lockup is
drawn outside its natural ratio, no rendered icon leaves the `ICON_SIZES` ladder, no icon-only
control is unnamed, and no workspace overflows horizontally at 375, 430, 768, 1366 or 1920px. Run
`npm run lint`, `npm run typecheck`, `npm test` and `npx playwright test` (`e2e/accessibility.spec.ts`
runs axe over every public route plus `/ui-gallery` and the 404; further axe coverage lives with
`/admin/members`, `/admin/staff`, `/account/profile`, reception, FAQ and trainer routes) before
shipping UI changes. `npm run dev` on a non-HTTPS port needs
`PLAYWRIGHT_EXTERNAL_SERVER=1 PLAYWRIGHT_BASE_URL=http://127.0.0.1:<port>` because the config
otherwise builds and starts the app, and production startup refuses an HTTP `BETTER_AUTH_URL`.

`npm run e2e:demo <spec files>` is the reproducible route: it boots a throwaway replica set, seeds
`scripts/demo-content.ts`, serves `next dev` on port 3100, and provisions one Owner, Member, Trainer
and Reception login so authenticated flows are possible. The password is generated per run and never
printed; `DEMO_E2E_ACCOUNTS=0` opts out. Those suites still need `SKELETON_HARNESS_AUTH=1` on the
command line, because the reception desk additionally expects membership and invitation fixtures this
seed does not create. Nothing in that harness can reach the project database: the seed refuses a
non-local host and any database name that does not end in `_demo`. The harness also refuses to start
when port 3100 is already serving: `next dev` would move to the next free port while the specs keep
pointing at 3100, so a second run would test the first run's server — with a password it does not
have — and report a wall of sign-in timeouts that look like application bugs.
