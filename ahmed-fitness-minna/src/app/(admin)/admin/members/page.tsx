import Link from "next/link";
import { redirect } from "next/navigation";
import { InlineActionPanel } from "@/components/admin/InlineActionPanel";
import { MemberInviteForm } from "@/components/admin/MemberInviteForm";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Table } from "@/components/ui/Table";
import { TextInput } from "@/components/ui/TextInput";
import { memberDirectoryQuerySchema } from "@/config/people-schema";
import { hasPermission } from "@/lib/authorization";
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

function accountStatusTone(status: string): "active" | "pending" | "suspended" {
  if (status === "suspended") return "suspended";
  if (status === "unverified") return "pending";
  return "active";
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
  const result = await getMemberDirectory(actor, query);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  if (result.total > 0 && query.page > totalPages) {
    redirect(
      `/admin/members?q=${encodeURIComponent(query.q)}&status=${query.status}&page=${totalPages}`,
    );
  }

  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title="Member management"
        description="Search verified member accounts and maintain their business profiles."
      />
      {hasPermission(actor, "members:create") ? (
        <InlineActionPanel
          actionLabel="Invite member"
          eyebrow="STAFF-ASSISTED REGISTRATION"
          title="Invite a member"
          hint="The member must verify their email and set their own password."
        >
          <MemberInviteForm />
        </InlineActionPanel>
      ) : null}
      <section className="people-card">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">MEMBER RECORDS</p>
            <h2>Registered members</h2>
          </div>
          <span className="people-count">{result.total.toLocaleString("en-NG")} records</span>
        </div>
        <form className="people-search" action="/admin/members" method="get">
          <Field
            id="member-search"
            label={
              hasPermission(actor, "members:private:read")
                ? "Search by name, email, phone or member number"
                : "Search by name or member number"
            }
          >
            <TextInput id="member-search" name="q" defaultValue={query.q} maxLength={120} />
          </Field>
          <Field id="member-status" label="Account status">
            <Select id="member-status" name="status" defaultValue={query.status}>
              <option value="all">All accounts</option>
              <option value="active">Active</option>
              <option value="unverified">Verification pending</option>
              <option value="suspended">Suspended</option>
            </Select>
          </Field>
          <input type="hidden" name="page" value="1" />
          <Button variant="secondary" type="submit">Search members</Button>
        </form>

        {result.members.length ? (
          <Table label="Members table" variant="admin">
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
                    <td data-label="Account">
                      <Badge tone={accountStatusTone(member.accountStatus)}>
                        {statusLabel(member.accountStatus)}
                      </Badge>
                    </td>
                    <td data-label="Registered">{new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(new Date(member.registeredAt))}</td>
                    <td data-label="Membership">
                      {member.membershipStatus === "none"
                        ? "No membership"
                        : member.membershipStatus}
                    </td>
                    <td data-label="Details">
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
          </Table>
        ) : (
          <EmptyState
            size="compact"
            headingLevel={3}
            title="No member accounts match this search."
            body="Try a different search or status filter. No example records are shown."
          />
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
    </>
  );
}
