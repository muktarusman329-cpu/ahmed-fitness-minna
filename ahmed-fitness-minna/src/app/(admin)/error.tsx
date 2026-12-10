"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";

export default function AdminError({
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
        <h1>This page could not load.</h1>
        <p className="status-copy">
          The requested records could not be fetched. Try again, or return to the dashboard.
        </p>
        <div className="status-actions">
          <Button onClick={reset}>Try again</Button>
          <ButtonLink href="/admin" variant="secondary">
            Back to dashboard
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
