"use client";

import Link from "next/link";
import { useEffect } from "react";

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
      <body style={{ margin: 0 }}>
        <main style={mainStyle}>
          <div>
            <h1>The site could not load.</h1>
            <p>Try again in a moment. If it keeps happening, contact the gym.</p>
            <p style={{ display: "flex", gap: "0.75rem", justifyContent: "center" }}>
              <button type="button" onClick={reset}>
                Try again
              </button>
              <Link href="/">Back to the home page</Link>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
