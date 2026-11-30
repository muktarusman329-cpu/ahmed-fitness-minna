import type { ReactNode } from "react";

type SectionHeadingProps = {
  id: string;
  title: string;
  intro?: string;
  action?: ReactNode;
};

export function SectionHeading({ id, title, intro, action }: SectionHeadingProps) {
  return (
    <div className="section-head">
      <div className="section-head__copy">
        <h2 id={id}>{title}</h2>
        {intro ? <p className="section-head__intro">{intro}</p> : null}
      </div>
      {action ? <div className="section-head__action">{action}</div> : null}
    </div>
  );
}
