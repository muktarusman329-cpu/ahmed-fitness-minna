import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { paymentQuerySchema } from "@/config/membership-schema";
import { hasPermission } from "@/lib/authorization";
import { getContent } from "@/server/content";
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

function formatNaira(amount: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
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
  const [content, result] = await Promise.all([
    getContent(),
    getAdminPayments(actor, query.data),
  ]);
  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Payment history"
      description="Server-verified Paystack transactions and their recorded references."
    >
      <form className="people-search membership-filter membership-filter--payments" action="/admin/payments" method="get">
        <label className="people-field">
          <span>Search member or reference</span>
          <input className="auth-input" name="q" defaultValue={query.data.q} maxLength={120} />
        </label>
        <label className="people-field">
          <span>Payment status</span>
          <select className="auth-input" name="status" defaultValue={query.data.status}>
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="succeeded">Succeeded</option>
            <option value="failed">Failed</option>
          </select>
        </label>
        <label className="people-field"><span>From</span><input className="auth-input" type="date" name="from" defaultValue={query.data.from} /></label>
        <label className="people-field"><span>To</span><input className="auth-input" type="date" name="to" defaultValue={query.data.to} /></label>
        <input type="hidden" name="page" value="1" />
        <button className="settings-secondary" type="submit">Filter payments</button>
      </form>
      <section className="people-card" aria-labelledby="admin-payment-table-title">
        <div className="admin-overview__heading">
          <div><p className="dashboard-empty__index">VERIFIED TRANSACTIONS</p><h2 id="admin-payment-table-title">Payment records</h2></div>
          <span className="people-count">{result.total.toLocaleString("en-NG")} records</span>
        </div>
        {result.payments.length ? (
          <div className="people-table-wrap">
            <table className="people-table">
              <thead><tr><th scope="col">Member</th><th scope="col">Date</th><th scope="col">Status</th><th scope="col">Amount</th><th scope="col">Provider reference</th><th scope="col">Subscription</th></tr></thead>
              <tbody>
                {result.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td><strong>{payment.memberName}</strong>{payment.memberNumber ? <span>{payment.memberNumber}</span> : null}{payment.memberEmail ? <span>{payment.memberEmail}</span> : null}</td>
                    <td>{formatDate(payment.paidAt ?? payment.createdAt)}</td>
                    <td><span className={`people-status people-status--${payment.status}`}>{payment.status}</span></td>
                    <td>{formatNaira(payment.amountNaira)}</td>
                    <td>{payment.reference}{payment.providerTransactionId ? <span>Provider transaction {payment.providerTransactionId}</span> : null}</td>
                    <td>{payment.subscriptionId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="people-empty"><h3>No payment records match these filters.</h3><p>No sample transactions or revenue totals are displayed.</p></div>
        )}
      </section>
      {result.total > result.pageSize ? (
        <nav className="people-pagination" aria-label="Payment result pages">
          {query.data.page > 1 ? <a href={`/admin/payments?q=${encodeURIComponent(query.data.q)}&status=${query.data.status}&from=${query.data.from ?? ""}&to=${query.data.to ?? ""}&page=${query.data.page - 1}`}>Previous</a> : <span aria-disabled="true">Previous</span>}
          <span>Page {query.data.page} of {Math.ceil(result.total / result.pageSize)}</span>
          {query.data.page * result.pageSize < result.total ? <a href={`/admin/payments?q=${encodeURIComponent(query.data.q)}&status=${query.data.status}&from=${query.data.from ?? ""}&to=${query.data.to ?? ""}&page=${query.data.page + 1}`}>Next</a> : <span aria-disabled="true">Next</span>}
        </nav>
      ) : null}
    </DashboardShell>
  );
}
