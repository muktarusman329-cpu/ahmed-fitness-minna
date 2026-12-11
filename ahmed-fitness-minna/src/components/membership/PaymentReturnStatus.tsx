"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { StatusIcon } from "@/components/ui/Icons";

type Props = { reference: string | null };
type PaymentStatus = "idle" | "checking" | "pending" | "succeeded" | "failed";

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
  const { showToast } = useToast();
  const [status, setStatus] = useState<PaymentStatus>("idle");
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
        showToast({ title: "Payment verified", description: "Your membership is active.", variant: "success" });
        router.refresh();
      } else if (nextStatus === "pending") {
        setMessage("Payment is still processing. You can safely check again shortly.");
        showToast({ title: "Payment is still processing", description: "Check again shortly. Membership access starts after confirmation.", variant: "warning" });
      } else {
        setMessage("Payment was not completed. No membership access has been activated.");
        showToast({ title: "Payment not completed", description: "No membership access has been activated.", variant: "error" });
      }
    } catch (error) {
      setStatus("failed");
      const message = error instanceof Error ? error.message : "Payment status could not be verified.";
      setMessage(message);
      showToast({ title: "Payment status could not be verified", description: message, variant: "error" });
    }
  }, [reference, router, showToast]);

  useEffect(() => {
    if (autoCheckStarted.current) return;
    autoCheckStarted.current = true;
    void verify();
  }, [verify]);

  const checking = status === "checking" || status === "idle";
  const title =
    checking
      ? "Confirming your payment"
      : status === "succeeded"
        ? "Payment confirmed"
        : status === "pending"
          ? "Payment pending"
          : "Payment not confirmed";

  return (
    <div className={`member-payment-return is-${status}`}>
      <section className="member-payment-return__card" aria-labelledby="membership-return-title" aria-busy={checking}>
        <span className="member-payment-return__icon" aria-hidden="true">
          {checking ? (
            <span className="member-payment-return__spinner" />
          ) : (
            <StatusIcon tone={status === "succeeded" ? "success" : status === "pending" ? "info" : "error"} size="feature" />
          )}
        </span>
        <p className="member-kicker">PAYMENT CONFIRMATION</p>
        <h2 id="membership-return-title">{title}</h2>
        <p className="member-payment-return__copy">
          {checking
            ? "This page checks the transaction directly with the payment provider. A redirect alone never activates a membership."
            : message}
        </p>
        <div className="member-payment-return__actions">
          {status === "idle" ? (
            <Button onClick={() => void verify()}>Verify payment</Button>
          ) : null}
          {status === "pending" || status === "failed" ? (
            <Button onClick={() => void verify()}>Check payment again</Button>
          ) : null}
          {status === "succeeded" && reference ? (
            <ButtonLink href={`/membership/receipt/${encodeURIComponent(reference)}`}>
              View receipt
            </ButtonLink>
          ) : null}
          {status !== "checking" ? (
            <ButtonLink href="/membership" variant="secondary">
              Return to membership
            </ButtonLink>
          ) : null}
        </div>
        {status === "checking" ? <p className="member-payment-return__status" role="status">Checking secure payment status…</p> : null}
        {reference ? <p className="member-payment-return__reference">Reference: {reference}</p> : null}
      </section>
    </div>
  );
}
