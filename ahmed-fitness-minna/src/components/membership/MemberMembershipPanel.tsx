"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { MemberMembershipData, MemberSubscriptionView } from "@/server/membership-service";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { Table } from "@/components/ui/Table";
import { ArrowRightIcon } from "@/components/ui/Icons";
import { formatNaira } from "@/lib/format";

type Props = { initialData: MemberMembershipData };

function formatDate(value: string | null): string {
  return value
    ? new Intl.DateTimeFormat("en-NG", { dateStyle: "long" }).format(new Date(value))
    : "Not active";
}

function statusLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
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

function currentSubscription(
  subscriptions: MemberSubscriptionView[],
): MemberSubscriptionView | null {
  const now = Date.now();
  return (
    subscriptions.find((subscription) => {
      if (subscription.status !== "active" && subscription.status !== "cancelled") return false;
      const start = subscription.startsAt ? new Date(subscription.startsAt).getTime() : 0;
      const end = subscription.expiresAt ? new Date(subscription.expiresAt).getTime() : 0;
      return start <= now && end > now;
    }) ?? null
  );
}

export function MemberMembershipPanel({ initialData }: Props) {
  const router = useRouter();
  const { showToast } = useToast();
  const [busyPlanId, setBusyPlanId] = useState("");
  const [busySubscriptionId, setBusySubscriptionId] = useState("");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const current = useMemo(
    () => currentSubscription(initialData.subscriptions),
    [initialData.subscriptions],
  );

  async function purchase(planId: string) {
    setBusyPlanId(planId);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch("/api/member/membership/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId, idempotencyKey: crypto.randomUUID() }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(result) ?? "Checkout could not be started.");
      if (
        typeof result !== "object" ||
        result === null ||
        !("authorizationUrl" in result) ||
        typeof result.authorizationUrl !== "string"
      ) {
        throw new Error("Checkout was created but the secure payment link is unavailable.");
      }
      const checkoutUrl = new URL(result.authorizationUrl);
      if (checkoutUrl.origin !== "https://checkout.paystack.com") {
        throw new Error("The payment provider returned an invalid checkout destination.");
      }
      showToast({ title: "Secure checkout ready", description: "Continue to Paystack to complete your membership payment.", variant: "info" });
      window.location.assign(checkoutUrl.toString());
    } catch (error) {
      const message = error instanceof Error ? error.message : "Checkout could not be started.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Checkout could not start", description: message, variant: "error" });
    } finally {
      setBusyPlanId("");
    }
  }

  async function cancel(subscription: MemberSubscriptionView) {
    if (!window.confirm("Cancel renewal? Your existing paid access will remain available until its expiry date.")) {
      return;
    }
    setBusySubscriptionId(subscription.id);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(
        `/api/member/membership/subscriptions/${encodeURIComponent(subscription.id)}`,
        { method: "PATCH" },
      );
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(result) ?? "Subscription could not be cancelled.");
      setMessage("Renewal cancelled. Your current paid access remains available until expiry.");
      showToast({ title: "Renewal cancelled", description: "Your paid access remains available until expiry.", variant: "success" });
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Subscription could not be cancelled.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Cancellation could not be completed", description: message, variant: "error" });
    } finally {
      setBusySubscriptionId("");
    }
  }

  const pendingSubscription = initialData.subscriptions.find((entry) => entry.status === "pending");

  return (
    <div className="member-portal">
      {message ? <Feedback tone={failed ? "error" : "info"}>{message}</Feedback> : null}

      {initialData.pendingCheckout ? (
        <section className="member-portal-notice" aria-labelledby="membership-pending-title">
          <span aria-hidden="true">i</span>
          <div>
            <p className="member-kicker">PAYMENT PENDING</p>
            <h2 id="membership-pending-title">{initialData.pendingCheckout.planName}</h2>
            <p>Your membership activates only after the payment provider confirms settlement.</p>
            {initialData.pendingCheckout.authorizationUrl ? (
              <a className="member-portal-link" href={initialData.pendingCheckout.authorizationUrl}>
                Continue secure checkout <span aria-hidden="true"><ArrowRightIcon size="micro" /></span>
              </a>
            ) : (
              <p>Payment setup is still being confirmed. Contact the gym if this remains unchanged.</p>
            )}
          </div>
        </section>
      ) : pendingSubscription ? (
        <section className="member-portal-notice" aria-labelledby="membership-pending-title">
          <span aria-hidden="true">i</span>
          <div>
            <p className="member-kicker">PAYMENT PENDING</p>
            <h2 id="membership-pending-title">{pendingSubscription.planName}</h2>
            <p>Payment confirmation is pending. No membership access has been activated yet.</p>
          </div>
        </section>
      ) : null}

      <section className="member-membership-hero" aria-labelledby="membership-current-title">
        <div className="member-membership-hero__top">
          <div>
            <p className="member-kicker">CURRENT MEMBERSHIP</p>
            <h2 id="membership-current-title">{current ? current.planName : "No current membership"}</h2>
          </div>
          <span className={`member-status-pill${current ? " is-active" : ""}`}>
            {current ? (current.status === "cancelled" ? "Access active" : "Active") : "Not active"}
          </span>
        </div>
        {current ? (
          <>
            <p className="member-membership-hero__copy">
              {current.status === "cancelled"
                ? "Renewal is cancelled; paid access remains available until the expiry date."
                : "Your membership is active for its recorded period."}
            </p>
            <dl className="member-membership-facts">
              <div><dt>Starts</dt><dd>{formatDate(current.startsAt)}</dd></div>
              <div><dt>Expires</dt><dd>{formatDate(current.expiresAt)}</dd></div>
              <div><dt>Payment status</dt><dd>Verified</dd></div>
              <div><dt>Payment reference</dt><dd>{current.paymentReference}</dd></div>
            </dl>
            {current.status === "active" ? (
              <Button
                variant="secondary"
                disabled={Boolean(busySubscriptionId)}
                loading={busySubscriptionId === current.id}
                onClick={() => void cancel(current)}
              >
                {busySubscriptionId === current.id ? "Cancelling…" : "Cancel renewal"}
              </Button>
            ) : null}
          </>
        ) : (
          <p className="member-membership-hero__copy">
            Once a published plan is purchased and verified, its membership details will appear here.
          </p>
        )}
      </section>

      <section className="member-portal-panel" aria-labelledby="membership-plans-title">
        <div className="member-portal-panel__heading">
          <div>
            <p className="member-kicker">AVAILABLE PLANS</p>
            <h2 id="membership-plans-title">Membership plans</h2>
            <p>Choose the plan that fits your training goals. Payment is completed securely with Paystack.</p>
          </div>
        </div>
        {initialData.plans.length ? (
          <div className="member-plan-grid">
            {initialData.plans.map((plan) => (
              <article className="member-plan-card" key={plan.id}>
                <div className="member-plan-card__heading">
                  <h3>{plan.name}</h3>
                  <strong>{formatNaira(plan.priceNaira)}</strong>
                </div>
                <p className="member-plan-card__duration">
                  {plan.duration} {plan.durationUnit}{plan.duration === 1 ? "" : "s"}
                </p>
                {plan.description ? <p>{plan.description}</p> : null}
                {plan.benefits.length ? (
                  <ul className="member-plan-benefits">
                    {plan.benefits.map((benefit, index) => (
                      <li key={`${plan.id}-${index}`}>{benefit}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="member-plan-card__muted">No benefits have been specified for this plan.</p>
                )}
                <Button
                  disabled={Boolean(busyPlanId) || Boolean(pendingSubscription)}
                  loading={busyPlanId === plan.id}
                  onClick={() => void purchase(plan.id)}
                >
                  {busyPlanId === plan.id ? "Preparing secure checkout…" : current ? "Renew / change plan" : "Choose plan"}
                </Button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            variant="inset" size="compact"
            headingLevel={3}
            title="No plans are currently available."
            body="The gym has not published any membership plans yet."
          />
        )}
      </section>

      <section className="member-portal-panel" aria-labelledby="subscription-history-title">
        <div className="member-portal-panel__heading">
          <div>
            <p className="member-kicker">MEMBERSHIP RECORDS</p>
            <h2 id="subscription-history-title">Subscription history</h2>
          </div>
        </div>
        {initialData.subscriptions.length ? (
          <Table label="Subscription history table" variant="member">
            <thead>
              <tr><th scope="col">Plan</th><th scope="col">Status</th><th scope="col">Period</th><th scope="col">Amount</th><th scope="col">Payment reference</th></tr>
            </thead>
            <tbody>
              {initialData.subscriptions.map((subscription) => (
                <tr key={subscription.id}>
                  <td data-label="Plan"><strong>{subscription.planName}</strong></td>
                  <td data-label="Status">
                    <span className={`member-record-status is-${subscription.status}`}>{statusLabel(subscription.status)}</span>
                  </td>
                  <td data-label="Period">{formatDate(subscription.startsAt)} – {formatDate(subscription.expiresAt)}</td>
                  <td data-label="Amount">{formatNaira(subscription.amountNaira)}</td>
                  <td data-label="Payment reference"><span className="member-reference">{subscription.paymentReference}</span></td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            variant="inset" size="compact"
            headingLevel={3}
            title="No subscription history."
            body="Verified memberships will appear here."
          />
        )}
      </section>

      <section className="member-portal-panel" aria-labelledby="payment-history-title">
        <div className="member-portal-panel__heading">
          <div>
            <p className="member-kicker">PAYMENT RECORDS</p>
            <h2 id="payment-history-title">Payment history</h2>
          </div>
        </div>
        {initialData.payments.length ? (
          <Table label="Payment history table" variant="member">
            <thead>
              <tr><th scope="col">Date</th><th scope="col">Status</th><th scope="col">Amount</th><th scope="col">Reference</th></tr>
            </thead>
            <tbody>
              {initialData.payments.map((payment) => (
                <tr key={payment.reference}>
                  <td data-label="Date">{formatDate(payment.paidAt ?? payment.createdAt)}</td>
                  <td data-label="Status">
                    <span className={`member-record-status is-${payment.status}`}>{statusLabel(payment.status)}</span>
                  </td>
                  <td data-label="Amount">{formatNaira(payment.amountNaira)}</td>
                  <td data-label="Reference"><span className="member-reference">{payment.reference}</span></td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            variant="inset" size="compact"
            headingLevel={3}
            title="No payment records."
            body="Payments appear only after a real checkout has been initialized."
          />
        )}
      </section>
    </div>
  );
}
