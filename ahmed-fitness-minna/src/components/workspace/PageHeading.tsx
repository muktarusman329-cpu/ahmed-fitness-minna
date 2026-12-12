type AdminPageHeadingProps = {
  role: string;
  title: string;
  /**
   * Only for a fact the title cannot carry. Every one of these shells already prints a kicker
   * naming the area and a heading naming the screen, so a third line that rephrases the heading is
   * what makes a workspace read as three headings at once.
   */
  description?: string;
};

export function AdminPageHeading({ role, title, description }: AdminPageHeadingProps) {
  return (
    <div className="admin-page-heading">
      <p className="auth-eyebrow">{role} workspace</p>
      <h1 className="dashboard-title">{title}</h1>
      {description ? <p className="dashboard-description">{description}</p> : null}
    </div>
  );
}

type MemberPageHeadingProps = {
  title: string;
  description?: string;
};

export function MemberPageHeading({ title, description }: MemberPageHeadingProps) {
  return (
    <header className="member-page-heading">
      <p className="member-kicker">MEMBER WORKSPACE</p>
      <h1>{title}</h1>
      {description ? <p className="member-page-description">{description}</p> : null}
    </header>
  );
}

type RolePageHeadingProps = {
  kicker: string;
  title: string;
  description?: string;
  className?: string;
};

export function RolePageHeading({ kicker, title, description, className }: RolePageHeadingProps) {
  return (
    <header className={className ? `role-page-heading ${className}` : "role-page-heading"}>
      <p className="role-kicker">{kicker}</p>
      <h1>{title}</h1>
      {description ? <p className="role-page-description">{description}</p> : null}
    </header>
  );
}
