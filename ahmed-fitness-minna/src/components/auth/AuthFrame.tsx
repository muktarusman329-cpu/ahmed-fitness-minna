import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { getContent } from "@/server/content";

export async function AuthFrame({ children }: { children: ReactNode }) {
  const content = await getContent();
  return (
    <main className="auth-layout">
      <aside className="auth-brand-panel">
        <Logo brand={content.brand} className="auth-brand-logo" priority />
        <div className="auth-brand-copy">
          <p className="auth-tagline">{content.brand.tagline}</p>
          <h2 className="auth-brand-heading">Premium Membership. Personalized Training.</h2>
          <p className="auth-brand-description">
            Join thousands transforming their fitness journey with AHMED FITNESS.
          </p>
        </div>
        <Link className="auth-home-link" href="/">Back to the website</Link>
      </aside>
      <div className="auth-layout__content">{children}</div>
    </main>
  );
}
