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
  /**
   * Only for a fact the title cannot carry. A panel with no description is the normal case:
   * the eyebrow names the area and the title states the purpose, and a third line that
   * rephrases the title is the reason these screens read as three headings at once.
   */
  description?: string;
  children: ReactNode;
}) {
  const content = await getContent();

  return (
    <section className="auth-card" aria-labelledby="auth-panel-title">
      <div className="auth-card__brand">
        <Logo brand={content.brand} className="auth-card__logo" />
      </div>
      <p className="auth-eyebrow">{eyebrow}</p>
      <h1
        id="auth-panel-title"
        className={description ? "auth-title" : "auth-title auth-title--lead"}
      >
        {title}
      </h1>
      {description ? <p className="auth-description">{description}</p> : null}
      <div className="auth-card__body">{children}</div>
    </section>
  );
}
