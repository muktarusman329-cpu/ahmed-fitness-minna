import { redirect } from "next/navigation";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Table } from "@/components/ui/Table";
import { hasPermission } from "@/lib/authorization";
import { listLeadEnquiries } from "@/server/lead-directory";
import { listNewsletterSubscribers } from "@/server/newsletter";
import { requirePageRole } from "@/server/authz";
import { settleData } from "@/server/resilience";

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

  const [enquiriesResult, subscribersResult] = await Promise.all([
    settleData(listLeadEnquiries(actor), "lead enquiries"),
    settleData(listNewsletterSubscribers(actor), "newsletter subscribers"),
  ]);
  const enquiries = enquiriesResult.ok ? enquiriesResult.value : null;
  const subscribers = subscribersResult.ok ? subscribersResult.value : null;
  const activeSubscribers = subscribers?.filter((row) => row.status === "active").length ?? 0;

  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title="Enquiries & newsletter"
        description="Read website enquiries and manage newsletter subscriptions. No marketing email is sent from this site."
      />
      <section className="people-card" aria-labelledby="lead-enquiries-title">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">WEBSITE ENQUIRIES</p>
            <h2 id="lead-enquiries-title">Enquiry submissions</h2>
          </div>
          <span className="people-count">
            {enquiries === null
              ? "Unavailable"
              : `${enquiries.length.toLocaleString("en-NG")} records`}
          </span>
        </div>
        {enquiries === null ? (
          <EmptyState
            variant="inset" size="compact"
            headingLevel={3}
            tone="warning"
            title="Enquiries could not be loaded right now."
            body="Refresh the page to try again."
          />
        ) : enquiries.length ? (
          <Table label="Enquiries table" variant="admin">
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
                    <td data-label="Topic">{lead.interest}</td>
                    <td data-label="Message" className="people-table__message">
                      {lead.message || "No message provided."}
                    </td>
                    <td data-label="Received">
                      <time dateTime={lead.createdAt}>{formatDateTime(lead.createdAt)}</time>
                    </td>
                  </tr>
                ))}
              </tbody>
          </Table>
        ) : (
          <EmptyState
            variant="inset"
            size="compact"
            headingLevel={3}
            title="No enquiries have been submitted yet."
            body="The public enquiry form writes here once someone contacts the gym."
          />
        )}
      </section>

      <section className="people-card" aria-labelledby="newsletter-subscribers-title">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">NEWSLETTER</p>
            <h2 id="newsletter-subscribers-title">Newsletter subscribers</h2>
          </div>
          <span className="people-count">
            {subscribers === null
              ? "Unavailable"
              : `${activeSubscribers.toLocaleString("en-NG")} active of ${subscribers.length.toLocaleString("en-NG")} total`}
          </span>
        </div>
        <p>
          Consent is required to subscribe. New subscriptions stay pending until the person opens
          the emailed confirmation link; duplicate emails are stored once.
        </p>
        {subscribers === null ? (
          <EmptyState
            variant="inset"
            size="compact"
            headingLevel={3}
            tone="warning"
            title="Newsletter subscribers could not be loaded right now."
            body="Refresh the page to try again."
          />
        ) : subscribers.length ? (
          <Table label="Newsletter subscribers table" variant="admin">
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
                    <td data-label="Status">
                      <Badge
                        tone={
                          subscriber.status === "active"
                            ? "active"
                            : subscriber.status === "pending"
                              ? "pending"
                              : "neutral"
                        }
                      >
                        {subscriber.status === "active"
                          ? "Active"
                          : subscriber.status === "pending"
                            ? "Pending confirmation"
                            : "Unsubscribed"}
                      </Badge>
                    </td>
                    <td data-label="Source">{subscriber.source}</td>
                    <td data-label="Consent given">
                      <time dateTime={subscriber.consentAt}>
                        {formatDateTime(subscriber.consentAt)}
                      </time>
                    </td>
                    <td data-label="Unsubscribed">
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
          </Table>
        ) : (
          <EmptyState
            size="compact"
            variant="inset"
            headingLevel={3}
            title="No newsletter subscribers yet."
            body="The footer form stores confirmed subscriptions here."
          />
        )}
      </section>
    </>
  );
}
