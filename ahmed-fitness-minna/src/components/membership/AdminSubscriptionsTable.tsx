"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminSubscriptionView } from "@/server/membership-service";
import { useToast, type ToastVariant } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { Table } from "@/components/ui/Table";
import { formatNaira } from "@/lib/format";

type Props = { subscriptions: AdminSubscriptionView[] };
type SubscriptionAction = "suspend" | "reactivate" | "cancel";

export type SubscriptionToast = {
  title: string;
  description?: string;
  variant: ToastVariant;
};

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

function completedAction(action: SubscriptionAction): string {
  if (action === "suspend") return "suspended";
  if (action === "reactivate") return "reactivated";
  return "cancelled";
}

// Cancellation is final for the member, so it is flagged as a warning even
// though the requested action itself succeeded.
export function subscriptionActionToast(action: SubscriptionAction, memberName: string): SubscriptionToast {
  return {
    title: `Subscription ${completedAction(action)}`,
    description: memberName ? `${memberName} · Membership records updated.` : "Membership records updated.",
    variant: action === "cancel" ? "warning" : "success",
  };
}

/** What the confirmation dialog has to say before an administrator cancels a period. */
export function cancellationSummary(subscription: AdminSubscriptionView): string {
  const until = subscription.expiresAt
    ? formatDate(subscription.expiresAt)
    : "its recorded expiry date";
  return (
    `${subscription.memberName}'s ${subscription.planName} membership will stop renewing. ` +
    `Paid access runs until ${until}. The record and its payment history are kept, and the ` +
    `member can purchase a new period to continue afterwards.`
  );
}

export function subscriptionFailureToast(message: string): SubscriptionToast {
  return { title: "Subscription could not be updated", description: message, variant: "error" };
}

export function AdminSubscriptionsTable({ subscriptions }: Props) {
  const router = useRouter();
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState("");
  const [cancelTarget, setCancelTarget] = useState<AdminSubscriptionView | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  function requestCancel(subscription: AdminSubscriptionView) {
    setMessage("");
    setFailed(false);
    setCancelTarget(subscription);
  }

  async function updateStatus(subscription: AdminSubscriptionView, action: SubscriptionAction) {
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
      if (action === "cancel") setCancelTarget(null);
      showToast(subscriptionActionToast(action, subscription.memberName));
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Subscription could not be updated.";
      setFailed(true);
      setMessage(message);
      showToast(subscriptionFailureToast(message));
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
      {message ? <Feedback tone={failed ? "error" : "info"}>{message}</Feedback> : null}
      {subscriptions.length ? (
        <Table label="Membership periods table" variant="admin">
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
                <td data-label="Plan">{subscription.planName}</td>
                <td data-label="Status"><span className={`people-status people-status--${subscription.status}`}>{subscription.status}</span></td>
                <td data-label="Period">{formatDate(subscription.startsAt)} – {formatDate(subscription.expiresAt)}</td>
                <td data-label="Paid">{formatNaira(subscription.amountNaira)}</td>
                <td data-label="Reference">{subscription.paymentReference}</td>
                <td data-label="Actions">
                  <div className="membership-row-actions">
                    {subscription.status === "active" ? (
                      <>
                        <Button variant="secondary" disabled={Boolean(busyId)} loading={busyId === subscription.id} onClick={() => void updateStatus(subscription, "suspend")}>
                          {busyId === subscription.id ? "Updating…" : "Suspend"}
                        </Button>
                        <Button variant="danger" disabled={Boolean(busyId)} onClick={() => requestCancel(subscription)}>Cancel</Button>
                      </>
                    ) : subscription.status === "suspended" ? (
                      <Button variant="secondary" disabled={Boolean(busyId)} loading={busyId === subscription.id} onClick={() => void updateStatus(subscription, "reactivate")}>
                        {busyId === subscription.id ? "Updating…" : "Reactivate"}
                      </Button>
                    ) : null}
                  </div>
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
          title="No subscriptions match this filter."
          body="Only persisted membership records appear here."
        />
      )}

      <Dialog
        open={cancelTarget !== null}
        className="dialog"
        onOpenChange={(open) => {
          if (!open && !busyId) setCancelTarget(null);
        }}
        title="Cancel this membership?"
        description={cancelTarget ? cancellationSummary(cancelTarget) : undefined}
      >
        <div className="dialog__actions">
          <Button variant="secondary" disabled={Boolean(busyId)} onClick={() => setCancelTarget(null)}>
            Keep subscription
          </Button>
          <Button
            variant="danger"
            loading={Boolean(busyId)}
            onClick={() => {
              if (cancelTarget) void updateStatus(cancelTarget, "cancel");
            }}
          >
            Cancel membership
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
