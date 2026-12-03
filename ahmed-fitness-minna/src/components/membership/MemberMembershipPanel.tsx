"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { MemberMembershipData, MemberSubscriptionView } from "@/server/membership-service";

type Props = { initialData: MemberMembershipData };

function formatNaira(amount: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value: string | null): string {
  return value
    ? new Intl.DateTimeFormat("en-NG", { dateStyle: "long" }).format(new Date(value))
    : "Not active";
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
      window.location.assign(checkoutUrl.toString());
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Checkout could not be started.");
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
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Subscription could not be cancelled.");
    } finally {
      setBusySubscriptionId("");
    }
  }

  const pendingSubscription = initialData.subscriptions.find((entry) => entry.status === "pending");

  return (
    <div className="membership-workspace">
      {message ? (
        <p className={failed ? "settings-feedback settings-feedback--error" : "settings-feedback"} role="status">
          {message}
        </p>
      ) : null}
      {initialData.pendingCheckout ? (
        <section className="people-card membership-current" aria-labelledby="membership-pending-title">
          <p className="dashboard-empty__index">PAYMENT PENDING</p>
          <h2 id="membership-pending-title">{initialData.pendingCheckout.planName}</h2>
          <p>Your membership activates only after the payment provider confirms settlement.</p>
          {initialData.pendingCheckout.authorizationUrl ? (
            <a className="admin-overview__action" href={initialData.pendingCheckout.authorizationUrl}>
              Continue secure checkout
            </a>
          ) : (
            <p>Payment setup is still being confirmed. Contact the gym if this remains unchanged.</p>
          )}
        </section>
      ) : pendingSubscription ? (
        <section className="people-card membership-current" aria-labelledby="membership-pending-title">
          <p className="dashboard-empty__index">PAYMENT PENDING</p>
          <h2 id="membership-pending-title">{pendingSubscription.planName}</h2>
          <p>Payment confirmation is pending. No membership access has been activated yet.</p>
        </section>
      ) : null}

      <section className="people-card membership-current" aria-labelledby="membership-current-title">
        <p className="dashboard-empty__index">CURRENT MEMBERSHIP</p>
        <h2 id="membership-current-title">
          {current ? current.planName : "No current membership"}
        </h2>
        {current ? (
          <>
            <p>
              {current.status === "cancelled"
                ? "Renewal is cancelled; paid access remains available until the expiry date."
                : "Your membership is active for its recorded period."}
            </p>
            <dl className="people-facts">
              <div><dt>Membership status</dt><dd>{current.status}</dd></div>
              <div><dt>Starts</dt><dd>{formatDate(current.startsAt)}</dd></div>
              <div><dt>Expires</dt><dd>{formatDate(current.expiresAt)}</dd></div>
              <div><dt>Payment status</dt><dd>Verified</dd></div>
              <div><dt>Payment reference</dt><dd>{current.paymentReference}</dd></div>
            </dl>
            {current.status === "active" ? (
              <button
                className="settings-secondary"
                type="button"
                disabled={Boolean(busySubscriptionId)}
                onClick={() => void cancel(current)}
              >
                {busySubscriptionId === current.id ? "Cancelling…" : "Cancel renewal"}
              </button>
            ) : null}
          </>
        ) : (
          <p>Once a published plan is purchased and verified, its membership details will appear here.</p>
        )}
      </section>

      <section className="people-card" aria-labelledby="membership-plans-title">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">AVAILABLE PLANS</p>
            <h2 id="membership-plans-title">Membership plans</h2>
          </div>
        </div>
        {initialData.plans.length ? (
          <div className="membership-plan-list">
            {initialData.plans.map((plan) => (
              <article className="membership-plan-card" key={plan.id}>
                <div className="membership-plan-card__heading">
                  <h3>{plan.name}</h3>
                  <strong>{formatNaira(plan.priceNaira)}</strong>
                </div>
                {plan.description ? <p>{plan.description}</p> : null}
                <p className="membership-plan-meta">{plan.duration} {plan.durationUnit}{plan.duration === 1 ? "" : "s"}</p>
                {plan.benefits.length ? (
                  <ul className="membership-benefits">
                    {plan.benefits.map((benefit, index) => <li key={`${plan.id}-${index}`}>{benefit}</li>)}
                  </ul>
                ) : <p>No benefits have been specified for this plan.</p>}
                <button
                  className="settings-save"
                  type="button"
                  disabled={Boolean(busyPlanId) || Boolean(pendingSubscription)}
                  onClick={() => void purchase(plan.id)}
                >
                  {busyPlanId === plan.id ? "Preparing secure checkout…" : current ? "Renew / change plan" : "Choose plan"}
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="people-empty">
            <h3>No plans are currently available.</h3>
            <p>The gym has not published any membership plans yet.</p>
          </div>
        )}
      </section>

      <section className="people-card" aria-labelledby="subscription-history-title">
        <p className="dashboard-empty__index">MEMBERSHIP RECORDS</p>
        <h2 id="subscription-history-title">Subscription history</h2>
        {initialData.subscriptions.length ? (
          <div className="people-table-wrap">
            <table className="people-table">
              <thead>
                <tr><th scope="col">Plan</th><th scope="col">Status</th><th scope="col">Period</th><th scope="col">Amount</th><th scope="col">Payment reference</th></tr>
              </thead>
              <tbody>
                {initialData.subscriptions.map((subscription) => (
                  <tr key={subscription.id}>
                    <td>{subscription.planName}</td>
                    <td><span className={`people-status people-status--${subscription.status}`}>{subscription.status}</span></td>
                    <td>{formatDate(subscription.startsAt)} – {formatDate(subscription.expiresAt)}</td>
                    <td>{formatNaira(subscription.amountNaira)}</td>
                    <td>{subscription.paymentReference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="people-empty"><h3>No subscription history.</h3><p>Verified memberships will appear here.</p></div>
        )}
      </section>

      <section className="people-card" aria-labelledby="payment-history-title">
        <p className="dashboard-empty__index">PAYMENT RECORDS</p>
        <h2 id="payment-history-title">Payment history</h2>
        {initialData.payments.length ? (
          <div className="people-table-wrap">
            <table className="people-table">
              <thead>
                <tr><th scope="col">Date</th><th scope="col">Status</th><th scope="col">Amount</th><th scope="col">Reference</th></tr>
              </thead>
              <tbody>
                {initialData.payments.map((payment) => (
                  <tr key={payment.reference}>
                    <td>{formatDate(payment.paidAt ?? payment.createdAt)}</td>
                    <td><span className={`people-status people-status--${payment.status}`}>{payment.status}</span></td>
                    <td>{formatNaira(payment.amountNaira)}</td>
                    <td>{payment.reference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="people-empty"><h3>No payment records.</h3><p>Payments appear only after a real checkout has been initialized.</p></div>
        )}
      </section>
    </div>
  );
}
