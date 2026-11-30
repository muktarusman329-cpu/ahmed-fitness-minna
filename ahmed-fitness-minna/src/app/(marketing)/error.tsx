"use client";

import { useEffect } from "react";
import { ButtonLink } from "@/components/ui/ButtonLink";

export default function MarketingError({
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
        <h1>Something went wrong.</h1>
        <p className="status-copy">
          The page could not load. Try again, or go back to the home page. If it keeps happening,
          contact the gym using the details in the footer.
        </p>
        <div className="status-actions">
          <button type="button" className="btn btn--primary" onClick={reset}>
            Try again
          </button>
          <ButtonLink href="/" variant="secondary">
            Back to the home page
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
