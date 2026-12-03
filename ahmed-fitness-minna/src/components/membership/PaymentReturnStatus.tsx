"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Props = { reference: string | null };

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

export function PaymentReturnStatus({ reference }: Props) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "checking" | "pending" | "succeeded" | "failed">("idle");
  const [message, setMessage] = useState("");
  const autoCheckStarted = useRef(false);

  const verify = useCallback(async () => {
    if (!reference) {
      setStatus("failed");
      setMessage("A payment reference was not returned.");
      return;
    }
    setStatus("checking");
    setMessage("");
    try {
      const response = await fetch("/api/member/membership/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(result) ?? "Payment status could not be verified.");
      if (
        typeof result !== "object" ||
        result === null ||
        !("status" in result) ||
        (result.status !== "pending" && result.status !== "succeeded" && result.status !== "failed")
      ) {
        throw new Error("The payment provider response could not be confirmed.");
      }
      const nextStatus = result.status;
      setStatus(nextStatus);
      if (nextStatus === "succeeded") {
        setMessage("Payment verified. Your membership is active.");
        router.refresh();
      } else if (nextStatus === "pending") {
        setMessage("Payment is still processing. You can safely check again shortly.");
      } else {
        setMessage("Payment was not completed. No membership access has been activated.");
      }
    } catch (error) {
      setStatus("failed");
      setMessage(error instanceof Error ? error.message : "Payment status could not be verified.");
    }
  }, [reference, router]);

  useEffect(() => {
    if (autoCheckStarted.current) return;
    autoCheckStarted.current = true;
    void verify();
  }, [verify]);

  return (
    <section className="people-card membership-return" aria-labelledby="membership-return-title">
      <p className="dashboard-empty__index">PAYMENT CONFIRMATION</p>
      <h2 id="membership-return-title">
        {status === "checking" || status === "idle"
          ? "Confirming your payment"
          : status === "succeeded"
            ? "Payment confirmed"
            : status === "pending"
              ? "Payment pending"
              : "Payment not confirmed"}
      </h2>
      <p>
        {status === "idle" || status === "checking"
          ? "This page checks the transaction directly with the payment provider. A redirect alone never activates a membership."
          : message}
      </p>
      {status === "idle" ? (
        <button className="settings-save" type="button" onClick={() => void verify()}>
          Verify payment
        </button>
      ) : null}
      {status === "pending" || status === "failed" ? (
        <button className="settings-secondary" type="button" onClick={() => void verify()}>
          Check payment again
        </button>
      ) : null}
      {status === "checking" ? <p role="status">Checking secure payment status…</p> : null}
      {status !== "checking" ? (
        <a className="admin-overview__action" href="/membership">Return to membership</a>
      ) : null}
      {reference ? <p className="membership-plan-meta">Reference: {reference}</p> : null}
    </section>
  );
}
