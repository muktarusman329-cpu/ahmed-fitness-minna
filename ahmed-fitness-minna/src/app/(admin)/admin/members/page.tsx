import Link from "next/link";
import { redirect } from "next/navigation";
import { MemberInviteForm } from "@/components/admin/MemberInviteForm";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { memberDirectoryQuerySchema } from "@/config/people-schema";
import { hasPermission } from "@/lib/authorization";
import { getContent } from "@/server/content";
import { getMemberDirectory } from "@/server/member-management";
import { requirePageRole } from "@/server/authz";

type SearchParams = {
  q?: string | string[];
  status?: string | string[];
  page?: string | string[];
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function statusLabel(status: string): string {
  if (status === "suspended") return "Suspended";
  if (status === "unverified") return "Verification pending";
  return "Active";
}

export default async function AdminMembersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "members:read")) redirect("/admin");
  const params = await searchParams;
  const query = memberDirectoryQuerySchema.parse({
    q: first(params.q),
    status: first(params.status),
    page: first(params.page),
  });
  const [content, result] = await Promise.all([
    getContent(),
    getMemberDirectory(actor, query),
  ]);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  if (result.total > 0 && query.page > totalPages) {
    redirect(
      `/admin/members?q=${encodeURIComponent(query.q)}&status=${query.status}&page=${totalPages}`,
    );
  }

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Member management"
      description="Search verified member accounts and maintain their business profiles."
    >
      <section className="people-card">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">MEMBER RECORDS</p>
            <h2>Registered members</h2>
          </div>
          <span className="people-count">{result.total.toLocaleString("en-NG")} records</span>
        </div>
        <form className="people-search" action="/admin/members" method="get">
          <label className="people-field">
            <span>
              {hasPermission(actor, "members:private:read")
                ? "Search by name, email, phone or member number"
                : "Search by name or member number"}
            </span>
            <input className="auth-input" name="q" defaultValue={query.q} maxLength={120} />
          </label>
          <label className="people-field">
            <span>Account status</span>
            <select className="auth-input" name="status" defaultValue={query.status}>
              <option value="all">All accounts</option>
              <option value="active">Active</option>
              <option value="unverified">Verification pending</option>
              <option value="suspended">Suspended</option>
            </select>
          </label>
          <input type="hidden" name="page" value="1" />
          <button className="settings-secondary" type="submit">Search members</button>
        </form>

        {result.members.length ? (
          <div className="people-table-wrap">
            <table className="people-table">
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">Account</th>
                  <th scope="col">Registered</th>
                  <th scope="col">Membership</th>
                  <th scope="col"><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody>
                {result.members.map((member) => (
                  <tr key={member.userId}>
                    <td>
                      <strong>{member.fullName}</strong>
                      <span>{member.memberNumber ?? "Member number unavailable"}</span>
                      {member.email ? <span>{member.email}</span> : null}
                    </td>
                    <td>
                      <span className={`people-status people-status--${member.accountStatus}`}>
                        {statusLabel(member.accountStatus)}
                      </span>
                    </td>
                    <td>{new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(new Date(member.registeredAt))}</td>
                    <td>
                      {member.membershipStatus === "none"
                        ? "No membership"
                        : member.membershipStatus}
                    </td>
                    <td>
                      <Link
                        className="people-row-link"
                        href={`/admin/members/${encodeURIComponent(member.userId)}`}
                      >
                        View profile
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="people-empty">
            <h3>No member accounts match this search.</h3>
            <p>Try a different search or status filter. No example records are shown.</p>
          </div>
        )}

        {result.total > result.pageSize ? (
          <nav className="people-pagination" aria-label="Member result pages">
            {query.page > 1 ? (
              <Link
                href={`/admin/members?q=${encodeURIComponent(query.q)}&status=${query.status}&page=${query.page - 1}`}
              >
                Previous
              </Link>
            ) : <span aria-disabled="true">Previous</span>}
            <span>Page {query.page} of {totalPages}</span>
            {query.page < totalPages ? (
              <Link
                href={`/admin/members?q=${encodeURIComponent(query.q)}&status=${query.status}&page=${query.page + 1}`}
              >
                Next
              </Link>
            ) : <span aria-disabled="true">Next</span>}
          </nav>
        ) : null}
      </section>

      {hasPermission(actor, "members:create") ? (
        <section className="people-card" aria-labelledby="invite-member-title">
          <p className="dashboard-empty__index">STAFF-ASSISTED REGISTRATION</p>
          <h2 id="invite-member-title">Invite a member</h2>
          <p>The member must verify their email and set their own password.</p>
          <MemberInviteForm />
        </section>
      ) : null}
    </DashboardShell>
  );
}
