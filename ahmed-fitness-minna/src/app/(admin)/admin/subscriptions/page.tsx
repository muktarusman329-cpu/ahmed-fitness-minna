import { redirect } from "next/navigation";
import { AdminSubscriptionsTable } from "@/components/membership/AdminSubscriptionsTable";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { TextInput } from "@/components/ui/TextInput";
import { subscriptionQuerySchema } from "@/config/membership-schema";
import { hasPermission } from "@/lib/authorization";
import { requirePageRole } from "@/server/authz";
import { getAdminSubscriptions } from "@/server/membership-service";

type SearchParams = {
  q?: string | string[];
  status?: string | string[];
  page?: string | string[];
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminSubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "subscriptions:read")) redirect("/admin");
  const params = await searchParams;
  const query = subscriptionQuerySchema.safeParse({
    q: first(params.q),
    status: first(params.status),
    page: first(params.page),
  });
  if (!query.success) redirect("/admin/subscriptions");
  const result = await getAdminSubscriptions(actor, query.data);
  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title="Subscriptions"
        description="Review genuine member subscription periods and apply authorized status changes."
      />
      <form className="people-search membership-filter" action="/admin/subscriptions" method="get">
        <Field id="subscription-search" label="Search members or payment references">
          <TextInput id="subscription-search" name="q" defaultValue={query.data.q} maxLength={120} />
        </Field>
        <Field id="subscription-status" label="Subscription status">
          <Select id="subscription-status" name="status" defaultValue={query.data.status}>
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="suspended">Suspended</option>
            <option value="cancelled">Cancelled</option>
            <option value="failed">Failed</option>
          </Select>
        </Field>
        <input type="hidden" name="page" value="1" />
        <Button variant="secondary" type="submit">Filter subscriptions</Button>
      </form>
      <AdminSubscriptionsTable subscriptions={result.subscriptions} />
      {result.total > result.pageSize ? (
        <nav className="people-pagination" aria-label="Subscription result pages">
          {query.data.page > 1 ? <a href={`/admin/subscriptions?q=${encodeURIComponent(query.data.q)}&status=${query.data.status}&page=${query.data.page - 1}`}>Previous</a> : <span aria-disabled="true">Previous</span>}
          <span>Page {query.data.page} of {Math.ceil(result.total / result.pageSize)}</span>
          {query.data.page * result.pageSize < result.total ? <a href={`/admin/subscriptions?q=${encodeURIComponent(query.data.q)}&status=${query.data.status}&page=${query.data.page + 1}`}>Next</a> : <span aria-disabled="true">Next</span>}
        </nav>
      ) : null}
    </>
  );
}
