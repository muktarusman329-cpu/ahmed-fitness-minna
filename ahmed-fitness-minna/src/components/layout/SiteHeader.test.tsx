import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { GymConfig } from "@/config/schema";
import { makeSiteContent } from "@/test/site-content";

const store = vi.hoisted(() => ({
  state: { data: null as unknown, error: null as unknown, isPending: true },
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: { useSession: () => store.state },
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import { SiteHeader } from "./SiteHeader";

const brand = (makeSiteContent().brand ?? {}) as GymConfig["brand"];
const navigation = [{ label: "Pricing", href: "/pricing" }] as GymConfig["navigation"];

function render(signedIn: boolean) {
  return renderToStaticMarkup(
    <SiteHeader
      brand={brand}
      navigation={navigation}
      whatsappHref="https://wa.me/2348000000000"
      showJoin
      signedIn={signedIn}
    />,
  );
}

describe("public header actions", () => {
  beforeEach(() => {
    store.state = { data: null, error: null, isPending: true };
  });

  it("paints the visitor actions from the session cookie on the first byte", () => {
    const html = render(false);

    expect(html).toContain('class="site-header__auth"');
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/register?next=%2Fmembership"');
    expect(html).not.toContain('href="/dashboard"');
    // The CMS-gated enquiry entry point stays next to them.
    expect(html).toContain('href="/join"');
  });

  it("paints the dashboard for a signed-in visitor with no join action at all", () => {
    const html = render(true);

    expect(html).toContain('href="/dashboard"');
    expect(html).not.toContain('href="/login"');
    expect(html).not.toContain('href="/register');
    // The mobile menu agrees with the desktop bar; it is the same component either way.
    expect(html.slice(html.indexOf('class="mobile-menu__actions"'))).toContain('href="/dashboard"');
  });

  it("carries the same actions into the mobile menu at full width", () => {
    const html = render(false);

    const menu = html.slice(html.indexOf('class="mobile-menu__actions"'));
    expect(menu).toContain('class="mobile-menu__auth"');
    expect(menu).toContain('href="/login"');
    expect(menu).toContain('href="/register?next=%2Fmembership"');
    // Real links with the shared button classes, not scripted click targets.
    expect(menu).toContain('class="btn btn--secondary btn--full" href="/login"');
    expect(menu).toContain('class="btn btn--primary btn--full" href="/register?next=%2Fmembership"');
  });
});
