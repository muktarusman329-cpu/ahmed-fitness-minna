import { describe, expect, it } from "vitest";
import {
  subscriptionActionToast,
  subscriptionFailureToast,
} from "@/components/membership/AdminSubscriptionsTable";

describe("admin subscription notifications", () => {
  it("confirms each completed status change with the member it affects", () => {
    expect(subscriptionActionToast("suspend", "Ada Okafor")).toEqual({
      title: "Subscription suspended",
      description: "Ada Okafor · Membership records updated.",
      variant: "success",
    });
    expect(subscriptionActionToast("reactivate", "Ada Okafor").title).toBe("Subscription reactivated");
  });

  it("flags a final cancellation as a warning even though it succeeded", () => {
    expect(subscriptionActionToast("cancel", "Ada Okafor")).toMatchObject({
      title: "Subscription cancelled",
      variant: "warning",
    });
  });

  it("omits an unknown member instead of rendering undefined", () => {
    expect(subscriptionActionToast("suspend", "").description).toBe("Membership records updated.");
  });

  it("reports failures with the server message and never as success", () => {
    expect(subscriptionFailureToast("Only active subscriptions can be suspended.")).toEqual({
      title: "Subscription could not be updated",
      description: "Only active subscriptions can be suspended.",
      variant: "error",
    });
  });
});
