import { redirect } from "next/navigation";
import { MembershipPlansPanel } from "@/components/membership/MembershipPlansPanel";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { TextInput } from "@/components/ui/TextInput";
import { membershipPlanQuerySchema } from "@/config/membership-schema";
import { hasPermission } from "@/lib/authorization";
import { requirePageRole } from "@/server/authz";
import { getMembershipPlanDirectory } from "@/server/membership-service";

type SearchParams = {
  q?: string | string[];
  status?: string | string[];
  page?: string | string[];
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminMembershipPlansPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "membership-plans:read")) redirect("/admin");
  const params = await searchParams;
  const query = membershipPlanQuerySchema.safeParse({
    q: first(params.q),
    status: first(params.status),
    page: first(params.page),
  });
  if (!query.success) redirect("/admin/membership-plans");
  const result = await getMembershipPlanDirectory(actor, query.data);
  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title="Membership plans"
        description="Create plans with owner-confirmed pricing and publish them when ready."
      />
      <form className="people-search membership-filter" action="/admin/membership-plans" method="get">
        <Field id="plan-search" label="Search plans">
          <TextInput id="plan-search" name="q" defaultValue={query.data.q} maxLength={120} />
        </Field>
        <Field id="plan-status" label="Plan status">
          <Select id="plan-status" name="status" defaultValue={query.data.status}>
            <option value="all">All plans</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </Select>
        </Field>
        <input type="hidden" name="page" value="1" />
        <Button variant="secondary" type="submit">Filter plans</Button>
      </form>
      <MembershipPlansPanel
        plans={result.plans}
        total={result.total}
        canWrite={hasPermission(actor, "membership-plans:write")}
      />
      {result.total > result.pageSize ? (
        <nav className="people-pagination" aria-label="Membership plan pages">
          {query.data.page > 1 ? (
            <a href={`/admin/membership-plans?q=${encodeURIComponent(query.data.q)}&status=${query.data.status}&page=${query.data.page - 1}`}>Previous</a>
          ) : <span aria-disabled="true">Previous</span>}
          <span>Page {query.data.page} of {Math.ceil(result.total / result.pageSize)}</span>
          {query.data.page * result.pageSize < result.total ? (
            <a href={`/admin/membership-plans?q=${encodeURIComponent(query.data.q)}&status=${query.data.status}&page=${query.data.page + 1}`}>Next</a>
          ) : <span aria-disabled="true">Next</span>}
        </nav>
      ) : null}
    </>
  );
}
