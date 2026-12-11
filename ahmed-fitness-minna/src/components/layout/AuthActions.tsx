"use client";

import { ButtonLink } from "@/components/ui/ButtonLink";
import { authClient } from "@/lib/auth-client";
import { DASHBOARD_PATH, SIGN_IN_PATH, signUpHref } from "@/lib/plans";

/**
 * The sign-in half of the public header. The server already read the session cookie to
 * paint this correctly on the first byte — no logged-in visitor ever sees "Sign up", and
 * no logged-out visitor ever sees "Dashboard" — and the shared Better Auth client store
 * then keeps it honest as the session changes inside this tab. A failed revalidation
 * keeps the server's answer rather than guessing that the visitor signed out.
 */
export function AuthActions({
  signedIn,
  presentation,
  onNavigate,
}: AuthActionsProps) {
  const { data, error, isPending } = authClient.useSession();
  const active = isPending || error ? signedIn : Boolean(data);
  const block = presentation === "block";
  const size = block ? "default" : "compact";

  return (
    <div className={block ? "mobile-menu__auth" : "site-header__auth"}>
      {active ? (
        <ButtonLink
          href={DASHBOARD_PATH}
          variant="primary"
          size={size}
          fullWidth={block}
          onClick={onNavigate}
        >
          Dashboard
        </ButtonLink>
      ) : (
        <>
          <ButtonLink
            href={SIGN_IN_PATH}
            variant="secondary"
            size={size}
            fullWidth={block}
            onClick={onNavigate}
          >
            Log in
          </ButtonLink>
          <ButtonLink
            href={signUpHref()}
            variant="primary"
            size={size}
            fullWidth={block}
            onClick={onNavigate}
          >
            Sign up
          </ButtonLink>
        </>
      )}
    </div>
  );
}

type AuthActionsProps = {
  /** Sign-in state resolved on the server from the session cookie. */
  signedIn: boolean;
  /** `compact` sits in the desktop bar, `block` fills the width of the mobile menu. */
  presentation: "compact" | "block";
  /** Lets the mobile menu close itself behind the navigation. */
  onNavigate?: () => void;
};
