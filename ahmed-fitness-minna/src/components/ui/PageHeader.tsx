import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  intro?: string;
  above?: ReactNode;
  children?: ReactNode;
};

export function PageHeader({ title, intro, above, children }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="container page-header__inner">
        {above ? <div className="page-header__above">{above}</div> : null}
        <h1>{title}</h1>
        {intro ? <p className="page-header__intro">{intro}</p> : null}
        {children ? <div className="page-header__extra">{children}</div> : null}
      </div>
    </header>
  );
}
