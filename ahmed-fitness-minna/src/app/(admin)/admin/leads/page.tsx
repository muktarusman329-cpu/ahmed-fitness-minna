import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { hasPermission } from "@/lib/authorization";
import { getContent } from "@/server/content";
import { listLeadEnquiries } from "@/server/lead-directory";
import { listNewsletterSubscribers } from "@/server/newsletter";
import { requirePageRole } from "@/server/authz";

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

export default async function AdminLeadsPage() {
  const actor = await requirePageRole(["Owner", "Administrator"]);
  if (!hasPermission(actor, "leads:read")) redirect("/admin");

  const [content, enquiries, subscribers] = await Promise.all([
    getContent(),
    listLeadEnquiries(actor),
    listNewsletterSubscribers(actor),
  ]);
  const activeSubscribers = subscribers.filter((row) => row.status === "active").length;

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Enquiries & newsletter"
      description="Read website enquiries and manage newsletter subscriptions. No marketing email is sent from this site."
    >
      <section className="people-card" aria-labelledby="lead-enquiries-title">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">WEBSITE ENQUIRIES</p>
            <h2 id="lead-enquiries-title">Enquiry submissions</h2>
          </div>
          <span className="people-count">{enquiries.length.toLocaleString("en-NG")} records</span>
        </div>
        {enquiries.length ? (
          <div className="people-table-wrap">
            <table className="people-table">
              <thead>
                <tr>
                  <th scope="col">Contact</th>
                  <th scope="col">Topic</th>
                  <th scope="col">Message</th>
                  <th scope="col">Received</th>
                </tr>
              </thead>
              <tbody>
                {enquiries.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <strong>{lead.name}</strong>
                      <span>
                        <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}>{lead.phone}</a>
                      </span>
                      {lead.email ? (
                        <span>
                          <a href={`mailto:${lead.email}`}>{lead.email}</a>
                        </span>
                      ) : null}
                    </td>
                    <td>{lead.interest}</td>
                    <td className="people-table__message">
                      {lead.message || "No message provided."}
                    </td>
                    <td>
                      <time dateTime={lead.createdAt}>{formatDateTime(lead.createdAt)}</time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="people-empty">
            <h3>No enquiries have been submitted yet.</h3>
            <p>The public enquiry form writes here once someone contacts the gym.</p>
          </div>
        )}
      </section>

      <section className="people-card" aria-labelledby="newsletter-subscribers-title">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">NEWSLETTER</p>
            <h2 id="newsletter-subscribers-title">Newsletter subscribers</h2>
          </div>
          <span className="people-count">
            {activeSubscribers.toLocaleString("en-NG")} active of{" "}
            {subscribers.length.toLocaleString("en-NG")} total
          </span>
        </div>
        <p>
          Consent is required to subscribe. People can resubscribe after unsubscribing; duplicate
          emails are stored once.
        </p>
        {subscribers.length ? (
          <div className="people-table-wrap">
            <table className="people-table">
              <thead>
                <tr>
                  <th scope="col">Email</th>
                  <th scope="col">Status</th>
                  <th scope="col">Source</th>
                  <th scope="col">Consent given</th>
                  <th scope="col">Unsubscribed</th>
                </tr>
              </thead>
              <tbody>
                {subscribers.map((subscriber) => (
                  <tr key={subscriber.email}>
                    <td>
                      <a href={`mailto:${subscriber.email}`}>{subscriber.email}</a>
                    </td>
                    <td>
                      <span className={`people-status people-status--${subscriber.status}`}>
                        {subscriber.status === "active" ? "Active" : "Unsubscribed"}
                      </span>
                    </td>
                    <td>{subscriber.source}</td>
                    <td>
                      <time dateTime={subscriber.consentAt}>
                        {formatDateTime(subscriber.consentAt)}
                      </time>
                    </td>
                    <td>
                      {subscriber.unsubscribedAt ? (
                        <time dateTime={subscriber.unsubscribedAt}>
                          {formatDateTime(subscriber.unsubscribedAt)}
                        </time>
                      ) : (
                        "Not unsubscribed"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="people-empty">
            <h3>No newsletter subscribers yet.</h3>
            <p>The footer form stores confirmed subscriptions here.</p>
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
