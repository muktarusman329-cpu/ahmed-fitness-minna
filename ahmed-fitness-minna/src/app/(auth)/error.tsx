"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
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
    <section className="auth-card" aria-labelledby="auth-error-title">
      <p className="auth-eyebrow">ACCOUNT ACCESS</p>
      <h1 id="auth-error-title" className="auth-title">This account page could not load.</h1>
      <p className="auth-description">Try again, or return to the sign-in page.</p>
      <div className="auth-error__actions">
        <Button variant="primary" type="button" className="auth-submit" onClick={reset}>
          Try again
        </Button>
        <ButtonLink href="/login" variant="secondary">
          Go to sign in
        </ButtonLink>
      </div>
    </section>
  );
}
