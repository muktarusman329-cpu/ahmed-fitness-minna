import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";
import { getContent } from "@/server/content";

export async function AuthPanel({
  eyebrow = "MEMBER ACCESS",
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const content = await getContent();

  return (
    <section className="auth-card" aria-labelledby="auth-panel-title">
      <div className="auth-card__brand">
        <Logo brand={content.brand} className="auth-card__logo" />
      </div>
      <p className="auth-eyebrow">{eyebrow}</p>
      <h1 id="auth-panel-title" className="auth-title">{title}</h1>
      <p className="auth-description">{description}</p>
      <div className="auth-card__body">{children}</div>
    </section>
  );
}
