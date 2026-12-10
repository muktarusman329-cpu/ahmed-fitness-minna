"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";

export default function MemberError({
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
        <h1>Your member workspace could not load.</h1>
        <p className="status-copy">
          Your account details could not be fetched. Try again, or return to your account.
        </p>
        <div className="status-actions">
          <Button onClick={reset}>Try again</Button>
          <ButtonLink href="/account" variant="secondary">
            Back to my account
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
