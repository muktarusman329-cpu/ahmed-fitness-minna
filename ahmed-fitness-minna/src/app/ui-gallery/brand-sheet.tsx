import type { GymConfig } from "@/config/schema";
import { Button } from "@/components/ui/Button";
import {
  CalendarCheckIcon,
  ICON_REGISTRY,
  ICON_SIZES,
  PlusIcon,
  type IconStep,
} from "@/components/ui/Icons";
import { Logo, LogoMark } from "@/components/ui/Logo";
import { Table, Th } from "@/components/ui/Table";

const SIZE_STEPS: Array<[IconStep, string]> = [
  ["micro", "affordance inside a 11–12px label row"],
  ["caption", "beside --step-small copy"],
  ["control", "inside a .btn or a toolbar control"],
  ["nav", "sidebar and drawer rows"],
  ["feature", "default: cards, empty states, chrome"],
  ["display", "a tile that carries the icon alone"],
  ["hero", "large panel-level empty/error state"],
];

const TYPE_ROLES: Array<[string, string, string]> = [
  ["display", "LAMAR FITNESS", "--type-display-* + --step-display"],
  ["page-title", "Page title (h1)", "--type-page-title-* + --step-h1"],
  ["section-title", "Section title (h2)", "--type-section-title-* + --step-h2"],
  ["subheading", "Subheading (h3)", "--type-subheading-* + --step-h3"],
  ["card-heading", "Card heading (h4)", "--type-card-heading-* + --step-h4"],
  ["body", "Body copy stays at --step-body with a 1.6 leading, so a paragraph reads the same on every surface.", "--type-body-* + --step-body"],
  ["supporting", "Supporting copy: the hint under a field or the line under a heading.", "--type-supporting-*"],
  ["label", "MEMBERSHIP", "--type-label-* + --step-eyebrow"],
  ["metric", "Active memberships", "--type-metric-*"],
  ["index", "04", "--type-index-*"],
  ["code", "LF-2026-0117-8842", "--type-code-family"],
];

const COLOUR_ROLES: Array<[string, string]> = [
  ["--color-accent", "signature red — fills, emphasis"],
  ["--color-accent-text", "red text on a light surface (AA against --color-bg)"],
  ["--color-dark", "obsidian — the ink of the brand"],
  ["--color-bg", "page background"],
  ["--color-white", "card and panel surface"],
  ["--color-text-secondary", "supporting copy"],
  ["--color-border", "hairline"],
  ["--color-border-inset", "dashed inset panel edge"],
];

/**
 * Development-only reference for the brand itself: which mark goes on which surface, the whole
 * icon vocabulary at the approved steps, the typography roles, and the colour tokens. It is a
 * sheet, not a landing page — every tile states the token or prop a surface is meant to use.
 */
export function BrandSheet({ brand }: { brand: GymConfig["brand"] }) {
  const Glyph = ICON_REGISTRY.check;
  const ArrowRight = ICON_REGISTRY["arrow-right"];
  return (
    <div className="ui-gallery" data-brand-sheet>
      <div className="ui-gallery__block">
        <h2>Brand mark</h2>
        <p className="ui-gallery__note">
          Both components resolve the configured brand, so an owner who uploads a new logo sees it
          here, in the header, in every workspace rail and in the browser tab. Nothing may render a
          literal path.
        </p>
        <div className="brand-sheet__surfaces">
          <figure className="brand-sheet__tile brand-sheet__tile--ink">
            <Logo brand={brand} surface="dark" />
            <figcaption>
              <code>{"<Logo surface=\"dark\" />"}</code> · brand.logo
            </figcaption>
          </figure>
          <figure className="brand-sheet__tile brand-sheet__tile--paper">
            <Logo brand={brand} surface="light" />
            <figcaption>
              <code>{"<Logo surface=\"light\" />"}</code> · brand.logoOnLight
            </figcaption>
          </figure>
          <figure className="brand-sheet__tile brand-sheet__tile--ink">
            <LogoMark brand={brand} />
            <figcaption>
              <code>{"<LogoMark />"}</code> · square logo, else the LF symbol
            </figcaption>
          </figure>
          <figure className="brand-sheet__tile brand-sheet__tile--paper">
            <LogoMark brand={brand} surface="light" />
            <figcaption>
              <code>{"<LogoMark surface=\"light\" />"}</code> · brand.favicon
            </figcaption>
          </figure>
        </div>
      </div>

      <div className="ui-gallery__block">
        <h2>Icon steps</h2>
        <p className="ui-gallery__note">
          One 24×24 grid, stroke 2, <code>currentColor</code>. A size is a step, never a number
          between them — <code>npm run design:audit</code> fails otherwise.
        </p>
        <ul className="brand-sheet__sizes">
          {SIZE_STEPS.map(([step, use]) => (
            <li key={step}>
              <span className="brand-sheet__size-glyph"><Glyph size={step} /></span>
              <strong>{step}</strong>
              <span className="brand-sheet__px">{ICON_SIZES[step]}px</span>
              <span className="brand-sheet__use">{use}</span>
            </li>
          ))}
        </ul>
        <div className="ui-gallery__row">
          <Button variant="primary" icon={<PlusIcon size="control" />}>Add member</Button>
          <Button variant="secondary" iconRight={<CalendarCheckIcon size="control" />}>Record attendance</Button>
          <Button variant="link" iconRight={<ArrowRight size="control" />}>Trailing icon on a link button</Button>
          {/* An icon-only control has to carry its own name; the glyph itself is aria-hidden. */}
          <Button variant="secondary" size="icon" aria-label="Add a member">
            <PlusIcon size="control" />
          </Button>
        </div>
      </div>

      <div className="ui-gallery__block">
        <h2>Icon vocabulary</h2>
        <p className="ui-gallery__note">
          Everything the app draws, from <code>ICON_REGISTRY</code>. A new glyph is added to
          <code> src/components/ui/Icons.tsx</code> and appears here; no surface imports an icon set
          of its own.
        </p>
        <ul className="brand-sheet__grid">
          {Object.entries(ICON_REGISTRY).map(([name, Icon]) => (
            <li key={name}>
              <Icon size="feature" />
              <code>{name}</code>
            </li>
          ))}
        </ul>
      </div>

      <div className="ui-gallery__block">
        <h2>Typography roles</h2>
        <p className="ui-gallery__note">
          A surface sets a role and a scale step; it does not set a family, a weight or a size.
        </p>
        <ul className="brand-sheet__type">
          {TYPE_ROLES.map(([role, sample, tokens]) => (
            <li key={role} className={`brand-type brand-type--${role}`}>
              <span className="brand-type__sample">{sample}</span>
              <code className="brand-type__tokens">{tokens}</code>
            </li>
          ))}
        </ul>
      </div>

      <div className="ui-gallery__block">
        <h2>Numerals</h2>
        <p className="ui-gallery__note">
          Money, counts and dates render at <code>font-variant-numeric: var(--type-numerals)</code>,
          so digits hold their column and two amounts compare digit by digit.
        </p>
        <Table label="Tabular numeral sample" className="brand-sheet__figures">
          <thead>
            <tr>
              <Th>Plan</Th>
              <Th>Monthly</Th>
              <Th>Renewal</Th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Starter</td>
              <td>₦12,500</td>
              <td>2026-11-02</td>
            </tr>
            <tr>
              <td>Open (12 months)</td>
              <td>₦248,000</td>
              <td>2027-01-19</td>
            </tr>
            <tr>
              <td>PT · 20 sessions</td>
              <td>₦1,050,000</td>
              <td>2026-12-31</td>
            </tr>
          </tbody>
        </Table>
      </div>

      <div className="ui-gallery__block">
        <h2>Colour roles</h2>
        <p className="ui-gallery__note">
          The palette is the brand contract in <code>src/config/theme.ts</code>; a new surface picks
          the role, and status hues are the only literals allowed by the audit.
        </p>
        <ul className="brand-sheet__colours">
          {COLOUR_ROLES.map(([token, use]) => (
            <li key={token}>
              <span className="brand-sheet__swatch" style={{ background: `var(${token})` }} />
              <code>{token}</code>
              <span>{use}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
