"use client";

import { useEffect } from "react";
import { ButtonLink } from "@/components/ui/ButtonLink";

export default function AdminMemberProfileError({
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
        <h1>This member profile could not load.</h1>
        <p className="status-copy">
          Payment and attendance records could not be fetched. Try again, or return to the
          members list.
        </p>
        <div className="status-actions">
          <button type="button" className="btn btn--primary" onClick={reset}>
            Try again
          </button>
          <ButtonLink href="/admin/members" variant="secondary">
            Back to members
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
