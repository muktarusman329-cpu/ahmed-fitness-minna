import { redirect } from "next/navigation";
import { paymentQuerySchema } from "@/config/membership-schema";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Table } from "@/components/ui/Table";
import { TextInput } from "@/components/ui/TextInput";
import { hasPermission } from "@/lib/authorization";
import { formatNaira } from "@/lib/format";
import { requirePageRole } from "@/server/authz";
import { getAdminPayments } from "@/server/membership-service";

type SearchParams = {
  q?: string | string[];
  status?: string | string[];
  from?: string | string[];
  to?: string | string[];
  page?: string | string[];
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function formatDate(value: string | null): string {
  return value
    ? new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "—";
}

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "payments:read")) redirect("/admin");
  const params = await searchParams;
  const query = paymentQuerySchema.safeParse({
    q: first(params.q),
    status: first(params.status),
    from: first(params.from),
    to: first(params.to),
    page: first(params.page),
  });
  if (!query.success) redirect("/admin/payments");
  const result = await getAdminPayments(actor, query.data);
  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title="Payment history"
        description="Server-verified Paystack transactions and their recorded references."
      />
      <form className="people-search membership-filter membership-filter--payments" action="/admin/payments" method="get">
        <Field id="payment-search" label="Search member or reference">
          <TextInput id="payment-search" name="q" defaultValue={query.data.q} maxLength={120} />
        </Field>
        <Field id="payment-status" label="Payment status">
          <Select id="payment-status" name="status" defaultValue={query.data.status}>
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="succeeded">Succeeded</option>
            <option value="failed">Failed</option>
          </Select>
        </Field>
        <Field id="payment-from" label="From">
          <TextInput id="payment-from" type="date" name="from" defaultValue={query.data.from} />
        </Field>
        <Field id="payment-to" label="To">
          <TextInput id="payment-to" type="date" name="to" defaultValue={query.data.to} />
        </Field>
        <input type="hidden" name="page" value="1" />
        <Button variant="secondary" type="submit">Filter payments</Button>
      </form>
      <section className="people-card" aria-labelledby="admin-payment-table-title">
        <div className="admin-overview__heading">
          <div><p className="dashboard-empty__index">VERIFIED TRANSACTIONS</p><h2 id="admin-payment-table-title">Payment records</h2></div>
          <span className="people-count">{result.total.toLocaleString("en-NG")} records</span>
        </div>
        {result.payments.length ? (
          <Table label="Payment records table" variant="admin">
              <thead><tr><th scope="col">Member</th><th scope="col">Date</th><th scope="col">Status</th><th scope="col">Amount</th><th scope="col">Provider reference</th><th scope="col">Subscription</th></tr></thead>
              <tbody>
                {result.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td><strong>{payment.memberName}</strong>{payment.memberNumber ? <span>{payment.memberNumber}</span> : null}{payment.memberEmail ? <span>{payment.memberEmail}</span> : null}</td>
                    <td data-label="Date">{formatDate(payment.paidAt ?? payment.createdAt)}</td>
                    <td data-label="Status"><Badge tone={payment.status === "succeeded" ? "success" : payment.status === "pending" ? "pending" : "danger"}>{payment.status}</Badge></td>
                    <td data-label="Amount">{formatNaira(payment.amountNaira)}</td>
                    <td data-label="Provider reference">{payment.reference}{payment.providerTransactionId ? <span>Provider transaction {payment.providerTransactionId}</span> : null}</td>
                    <td data-label="Subscription">{payment.subscriptionId}</td>
                  </tr>
                ))}
              </tbody>
          </Table>
        ) : (
          <EmptyState
            size="compact"
            headingLevel={3}
            title="No payment records match these filters."
            body="No sample transactions or revenue totals are displayed."
          />
        )}
      </section>
      {result.total > result.pageSize ? (
        <nav className="people-pagination" aria-label="Payment result pages">
          {query.data.page > 1 ? <a href={`/admin/payments?q=${encodeURIComponent(query.data.q)}&status=${query.data.status}&from=${query.data.from ?? ""}&to=${query.data.to ?? ""}&page=${query.data.page - 1}`}>Previous</a> : <span aria-disabled="true">Previous</span>}
          <span>Page {query.data.page} of {Math.ceil(result.total / result.pageSize)}</span>
          {query.data.page * result.pageSize < result.total ? <a href={`/admin/payments?q=${encodeURIComponent(query.data.q)}&status=${query.data.status}&from=${query.data.from ?? ""}&to=${query.data.to ?? ""}&page=${query.data.page + 1}`}>Next</a> : <span aria-disabled="true">Next</span>}
        </nav>
      ) : null}
    </>
  );
}
