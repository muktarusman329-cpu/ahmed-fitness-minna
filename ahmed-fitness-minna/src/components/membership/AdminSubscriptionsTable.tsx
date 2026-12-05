"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminSubscriptionView } from "@/server/membership-service";

type Props = { subscriptions: AdminSubscriptionView[] };

function formatNaira(amount: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value: string | null): string {
  return value
    ? new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(new Date(value))
    : "—";
}

function responseMessage(value: unknown): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "message" in value &&
    typeof value.message === "string"
  ) {
    return value.message;
  }
  return null;
}

function completedAction(action: "suspend" | "reactivate" | "cancel"): string {
  if (action === "suspend") return "suspended";
  if (action === "reactivate") return "reactivated";
  return "cancelled";
}

export function AdminSubscriptionsTable({ subscriptions }: Props) {
  const router = useRouter();
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function updateStatus(subscription: AdminSubscriptionView, action: "suspend" | "reactivate" | "cancel") {
    if (action === "cancel" && !window.confirm("Cancel this subscription? Paid access remains available until its expiry date.")) {
      return;
    }
    setBusyId(subscription.id);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(
        `/api/admin/subscriptions/${encodeURIComponent(subscription.id)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        },
      );
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(result) ?? "Subscription could not be updated.");
      setMessage(`Subscription ${completedAction(action)}.`);
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Subscription could not be updated.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="people-card" aria-labelledby="admin-subscription-table-title">
      <div className="admin-overview__heading">
        <div>
          <p className="dashboard-empty__index">SUBSCRIPTION RECORDS</p>
          <h2 id="admin-subscription-table-title">Membership periods</h2>
        </div>
        <span className="people-count">{subscriptions.length} shown</span>
      </div>
      {message ? <p className={failed ? "settings-feedback settings-feedback--error" : "settings-feedback"} role="status">{message}</p> : null}
      {subscriptions.length ? (
        <div className="people-table-wrap" role="region" aria-label="Membership periods table" tabIndex={0}>
          <table className="people-table">
            <thead>
              <tr>
                <th scope="col">Member</th>
                <th scope="col">Plan</th>
                <th scope="col">Status</th>
                <th scope="col">Period</th>
                <th scope="col">Paid</th>
                <th scope="col">Reference</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.map((subscription) => (
                <tr key={subscription.id}>
                  <td>
                    <strong>{subscription.memberName}</strong>
                    {subscription.memberNumber ? <span>{subscription.memberNumber}</span> : null}
                    {subscription.memberEmail ? <span>{subscription.memberEmail}</span> : null}
                  </td>
                  <td>{subscription.planName}</td>
                  <td><span className={`people-status people-status--${subscription.status}`}>{subscription.status}</span></td>
                  <td>{formatDate(subscription.startsAt)} – {formatDate(subscription.expiresAt)}</td>
                  <td>{formatNaira(subscription.amountNaira)}</td>
                  <td>{subscription.paymentReference}</td>
                  <td>
                    <div className="membership-row-actions">
                      {subscription.status === "active" ? (
                        <>
                          <button className="settings-secondary" type="button" disabled={Boolean(busyId)} onClick={() => void updateStatus(subscription, "suspend")}>
                            {busyId === subscription.id ? "Updating…" : "Suspend"}
                          </button>
                          <button className="settings-remove" type="button" disabled={Boolean(busyId)} onClick={() => void updateStatus(subscription, "cancel")}>Cancel</button>
                        </>
                      ) : subscription.status === "suspended" ? (
                        <button className="settings-secondary" type="button" disabled={Boolean(busyId)} onClick={() => void updateStatus(subscription, "reactivate")}>
                          {busyId === subscription.id ? "Updating…" : "Reactivate"}
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="people-empty"><h3>No subscriptions match this filter.</h3><p>Only persisted membership records appear here.</p></div>
      )}
    </section>
  );
}
