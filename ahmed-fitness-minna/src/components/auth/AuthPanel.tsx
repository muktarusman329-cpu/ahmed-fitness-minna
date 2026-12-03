import type { ReactNode } from "react";

export function AuthPanel({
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
  return (
    <section className="auth-panel" aria-labelledby="auth-panel-title">
      <p className="auth-eyebrow">{eyebrow}</p>
      <h1 id="auth-panel-title" className="auth-title">{title}</h1>
      <p className="auth-description">{description}</p>
      {children}
    </section>
  );
}
