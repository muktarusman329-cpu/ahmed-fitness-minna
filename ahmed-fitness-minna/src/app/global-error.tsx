"use client";

import Link from "next/link";
import { useEffect, type CSSProperties } from "react";

/**
 * This document renders its own <html>/<body>, so globals.css never loads and
 * neither do the shared `.btn` rules. The tokens below mirror the values in
 * src/app/globals.css and are re-declared here so the recovery actions still look
 * like the rest of the site. Keep the values in sync with the stylesheet.
 */
const tokenStyle = {
  "--brand-obsidian": "#0a0a0a",
  "--brand-white": "#ffffff",
  "--brand-red": "#e02020",
  "--brand-red-hover": "#c81c1c",
  "--brand-red-pressed": "#b31515",
  "--color-dark": "var(--brand-obsidian)",
  "--color-white": "var(--brand-white)",
  "--radius-base": "4px",
} as unknown as CSSProperties;

const mainStyle = {
  minHeight: "100vh",
  display: "grid",
  placeItems: "center",
  padding: "2rem",
  background: "#1c1c1c",
  color: "#f5f5f5",
  fontFamily: "system-ui, sans-serif",
  textAlign: "center",
} as const;

const actionStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "0.5rem",
  boxSizing: "border-box",
  minHeight: "46px",
  padding: "0 1.5rem",
  border: "1px solid transparent",
  borderRadius: "var(--radius-base)",
  background: "var(--brand-red)",
  color: "var(--color-white)",
  font: "inherit",
  fontSize: "0.96rem",
  fontWeight: 600,
  letterSpacing: "0.01em",
  lineHeight: "1.2",
  textDecoration: "none",
  whiteSpace: "nowrap",
  cursor: "pointer",
  transition: "background-color 160ms ease, border-color 160ms ease",
} as const;

const actionCss = `
  .global-error__action:hover { background: var(--brand-red-hover); }
  .global-error__action:active { background: var(--brand-red-pressed); }
  /* No global focus rule exists in this document, so the ring is declared here. */
  .global-error__action:focus-visible {
    outline: 2px solid var(--color-dark);
    outline-offset: 3px;
  }
`;

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en-NG">
      <body style={{ ...tokenStyle, margin: 0 }}>
        <style>{actionCss}</style>
        <main style={mainStyle}>
          <div>
            <h1>The site could not load.</h1>
            <p>Try again in a moment. If it keeps happening, contact the gym.</p>
            <p style={{ display: "flex", gap: "0.75rem", justifyContent: "center" }}>
              {/* design-audit:allow this boundary renders its own <html> with inline styles and injected CSS because globals.css may never have loaded, so <Button> cannot be assumed here. */}
              <button type="button" className="global-error__action" style={actionStyle} onClick={reset}>
                Try again
              </button>
              <Link href="/" className="global-error__action" style={actionStyle}>
                Back to the home page
              </Link>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
