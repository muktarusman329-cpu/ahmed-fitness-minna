"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";

export default function ReceptionError({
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
        <h1>The entrance workspace could not load.</h1>
        <p className="status-copy">
          Member access checks are unavailable right now. Try again, or return to the reception
          desk.
        </p>
        <div className="status-actions">
          <Button onClick={reset}>Try again</Button>
          <ButtonLink href="/reception" variant="secondary">
            Back to reception
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
