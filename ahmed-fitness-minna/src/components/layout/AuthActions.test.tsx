import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const store = vi.hoisted(() => ({
  state: { data: null as unknown, error: null as unknown, isPending: true },
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: { useSession: () => store.state },
}));

import { AuthActions } from "./AuthActions";

const SESSION = { data: { user: { id: "user-1", role: "Member" } }, error: null, isPending: false };
const NO_SESSION = { data: null, error: null, isPending: false };
const FAILED_LOOKUP = { data: null, error: { status: 500, message: "offline" }, isPending: false };

function render(signedIn: boolean, presentation: "compact" | "block" = "compact") {
  return renderToStaticMarkup(
    <AuthActions signedIn={signedIn} presentation={presentation} />,
  );
}

describe("public header sign-in actions", () => {
  beforeEach(() => {
    store.state = { data: null, error: null, isPending: true };
  });

  it("offers Log in and Sign up to a visitor, each straight at its own page", () => {
    const html = render(false);

    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/register?next=%2Fmembership"');
    expect(html).toContain(">Log in</a>");
    expect(html).toContain(">Sign up</a>");
    expect(html).not.toContain("Dashboard");
    // Sign up is the primary green action; Log in stays outlined.
    expect(html).toContain("btn--primary btn--compact");
    expect(html).toContain("btn--secondary btn--compact");
  });

  it("shows a signed-in visitor the dashboard instead of any join action", () => {
    const html = render(true);

    expect(html).toContain('href="/dashboard"');
    expect(html).toContain(">Dashboard</a>");
    expect(html).not.toContain('href="/login"');
    expect(html).not.toContain('href="/register');
  });

  it("follows the session store once it answers, so the bar changes after signing in", () => {
    store.state = SESSION;

    const html = render(false);

    expect(html).toContain('href="/dashboard"');
    expect(html).not.toContain('href="/register');
  });

  it("returns to the join actions when the session has expired", () => {
    store.state = NO_SESSION;

    const html = render(true);

    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/register?next=%2Fmembership"');
    expect(html).not.toContain('href="/dashboard"');
  });

  it("keeps the server's answer when the session cannot be re-read", () => {
    // Guessing signed-out here would show a Dashboard-less bar to someone who is signed in.
    store.state = FAILED_LOOKUP;

    expect(render(true)).toContain('href="/dashboard"');
    expect(render(false)).toContain('href="/register?next=%2Fmembership"');
  });

  it("stacks full-width actions inside the mobile menu", () => {
    const html = render(false, "block");

    expect(html).toContain('class="mobile-menu__auth"');
    expect(html).toContain("btn--full");
    // Default sizing, not the compact desktop pill, so the touch target stays generous.
    expect(html).not.toContain("btn--compact");
  });
});
