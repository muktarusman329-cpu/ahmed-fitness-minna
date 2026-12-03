"use client";

import { useEffect } from "react";
import { ButtonLink } from "@/components/ui/ButtonLink";

export default function AuthError({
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
    <div className="status-page status-page--inline">
      <div className="container status-page__inner">
        <p className="status-code">Error</p>
        <h1>This account page could not load.</h1>
        <p className="status-copy">
          Try again, or return to the sign-in page.
        </p>
        <div className="status-actions">
          <button type="button" className="btn btn--primary" onClick={reset}>
            Try again
          </button>
          <ButtonLink href="/login" variant="secondary">
            Go to sign in
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
