import { expect, test, type Page } from "@playwright/test";

/**
 * Registration is a three-step flow: details, password, then verification. Every register test
 * still has to walk it, so the shared walk lives here instead of being repeated per test.
 *
 * The page is settled before anything is typed. The fields are controlled React state, so a value
 * written before hydration is reset to empty when the island mounts and the click submits nothing.
 */
async function startRegistration(page: Page) {
  await page.goto("/register", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#register-email", { state: "visible", timeout: 20_000 });
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
}

async function continueToPassword(page: Page, name = "Ada Okafor", email = "ada@example.com") {
  await startRegistration(page);
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  // Reaching the second step is a client-side state change, so it also proves the page is hydrated.
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
}

test.describe("identity pages", () => {
  test("shows a generic invalid-credentials message", async ({ page }) => {
    await page.route("**/api/auth/sign-in/email", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ message: "Invalid credentials" }),
      }),
    );

    await page.goto("/login");
    await page.getByLabel("Email address").fill("member@example.com");
    await page.getByLabel("Password", { exact: true }).fill("invalid-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(
      page.getByText("Sign-in failed. Check your email and password, and verify your email address."),
    ).toBeVisible();
  });

  test("opens the login form for an account that has not verified its address", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
    await expect(page.getByRole("link", { name: "Resend a verification link" })).toHaveAttribute(
      "href",
      "/verify-email",
    );
  });

  test("public signup sends no role and redirects without email verification", async ({ page }) => {
    await page.route("**/api/auth/sign-up/email", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          token: "test-session",
          user: { id: "created-member", emailVerified: false },
        }),
      }),
    );
    await page.route("**/dashboard**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<main>Member dashboard</main>" }),
    );

    await continueToPassword(page);
    await page.getByLabel("Password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Long-secure-Password1!");

    const requestPromise = page.waitForRequest("**/api/auth/sign-up/email");
    await page.getByRole("button", { name: "Create member account" }).click();
    const request = await requestPromise;
    const dashboardUrl = new URL("/dashboard", page.url()).href;

    // The exact-equality assertion is what proves the claim in the test name: nothing beyond the
    // declared sign-up fields leaves the browser, so no role, tier or price can be smuggled along.
    // `student` is the account-type declaration and defaults to false when the box is left alone.
    expect(request.postDataJSON()).toEqual({
      name: "Ada Okafor",
      email: "ada@example.com",
      password: "Long-secure-Password1!",
      callbackURL: dashboardUrl,
      student: false,
    });
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("sends the student declaration when the account type is chosen at registration", async ({ page }) => {
    await page.route("**/api/auth/sign-up/email", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          token: "test-session",
          user: { id: "created-member", emailVerified: false },
        }),
      }),
    );
    await page.route("**/dashboard**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<main>Member dashboard</main>" }),
    );

    await startRegistration(page);
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Email address").fill("ada@example.com");
    await page.getByLabel("Register this account as a student account").check();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Long-secure-Password1!");

    const requestPromise = page.waitForRequest("**/api/auth/sign-up/email");
    await page.getByRole("button", { name: "Create member account" }).click();
    const body = (await requestPromise).postDataJSON();
    expect(body).toMatchObject({ student: true });
    expect(body).not.toHaveProperty("role");
    expect(body).not.toHaveProperty("discountPercent");
    expect(body).not.toHaveProperty("pricingTier");
  });

  test("does not submit an 8-to-11 character password under the existing server policy", async ({ page }) => {
    let submitted = false;
    await page.route("**/api/auth/sign-up/email", async (route) => {
      submitted = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await continueToPassword(page);
    const password = page.getByLabel("Password", { exact: true });
    await password.fill("ValidPass1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("ValidPass1!");
    await expect(page.getByText("Good")).toBeVisible();
    await page.getByRole("button", { name: "Create member account" }).click();

    await expect(page.getByText(/Use at least 12 characters/)).toBeVisible();
    expect(submitted).toBe(false);
  });

  test("shows weak strength and does not submit a short password", async ({ page }) => {
    let submitted = false;
    await page.route("**/api/auth/sign-up/email", async (route) => {
      submitted = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await continueToPassword(page);
    await page.getByLabel("Password", { exact: true }).fill("abc");
    await page.getByLabel("Confirm password", { exact: true }).fill("abc");
    await expect(page.getByText("Weak")).toBeVisible();
    await page.getByRole("button", { name: "Create member account" }).click();

    await expect(page.getByText(/Use at least 12 characters/)).toBeVisible();
    expect(submitted).toBe(false);
  });

  test("does not submit passwords that miss composition requirements", async ({ page }) => {
    let submitted = false;
    await page.route("**/api/auth/sign-up/email", async (route) => {
      submitted = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await continueToPassword(page);
    await page.getByLabel("Password", { exact: true }).fill("lowercaseonly");
    await page.getByLabel("Confirm password", { exact: true }).fill("lowercaseonly");
    await expect(page.getByText("Fair")).toBeVisible();
    await page.getByRole("button", { name: "Create member account" }).click();

    await expect(page.getByText(/Include an uppercase letter/)).toBeVisible();
    expect(submitted).toBe(false);
  });

  test("requires matching password confirmation before signup", async ({ page }) => {
    let submitted = false;
    await page.route("**/api/auth/sign-up/email", async (route) => {
      submitted = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await continueToPassword(page);
    await page.getByLabel("Password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Different-secure-Password1!");
    await page.getByRole("button", { name: "Create member account" }).click();

    await expect(page.getByText("Passwords do not match.")).toBeVisible();
    expect(submitted).toBe(false);
  });

  test("blocks the first step on an invalid name or email without submitting", async ({ page }) => {
    let submitted = false;
    await page.route("**/api/auth/sign-up/email", async (route) => {
      submitted = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await startRegistration(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await expect(page.getByText("Enter your full name.")).toBeVisible();
    await expect(page.getByText("Enter your email address.")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
    expect(submitted).toBe(false);

    await page.getByLabel("Full name").fill("A");
    await page.getByLabel("Email address").fill("not-an-email");
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await expect(page.getByText("Enter your full name.")).toBeVisible();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    expect(submitted).toBe(false);
  });

  test("keeps step one answers when the visitor goes back", async ({ page }) => {
    await continueToPassword(page);
    await page.getByLabel("Password", { exact: true }).fill("Long-secure-Password1!");

    await page.getByRole("button", { name: "Back" }).click();

    await expect(page.getByLabel("Full name")).toHaveValue("Ada Okafor");
    await expect(page.getByLabel("Email address")).toHaveValue("ada@example.com");
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  });

  test("stops at the verification step when signup returns no session token", async ({ page }) => {
    await page.route("**/api/auth/sign-up/email", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ token: null, user: { id: "created-member", emailVerified: false } }),
      }),
    );

    await continueToPassword(page);
    await page.getByLabel("Password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByRole("button", { name: "Create member account" }).click();

    const panel = page.locator(".auth-verify");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("Check your email");
    await expect(panel).toContainText("ada@example.com");
    await expect(panel.locator(".auth-steps")).toContainText("Step 3 of 3");
    await expect(page.getByRole("link", { name: "Open the verification page" })).toHaveAttribute(
      "href",
      "/verify-email",
    );
    await expect(page.getByRole("button", { name: "Resend the link" })).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test("password visibility controls work on registration", async ({ page }) => {
    await continueToPassword(page);
    const password = page.getByLabel("Password", { exact: true });
    const confirmation = page.getByLabel("Confirm password", { exact: true });

    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(password).toHaveAttribute("type", "password");

    await page.getByRole("button", { name: "Show confirm password" }).click();
    await expect(confirmation).toHaveAttribute("type", "text");
  });

  test("password visibility controls work on password reset", async ({ page }) => {
    await page.goto("/reset-password?token=test-token");
    const password = page.getByLabel("New password", { exact: true });
    const confirmation = page.getByLabel("Confirm password", { exact: true });

    await page.getByRole("button", { name: "Show new password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Show confirm password" }).click();
    await expect(confirmation).toHaveAttribute("type", "text");
  });

  test("prevents password reset when confirmation does not match", async ({ page }) => {
    let submitted = false;
    await page.route("**/api/auth/reset-password", async (route) => {
      submitted = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await page.goto("/reset-password?token=test-token");
    await page.getByLabel("New password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Different-secure-Password1!");
    await page.getByRole("button", { name: "Update password" }).click();

    await expect(page.getByText("Passwords do not match.")).toBeVisible();
    expect(submitted).toBe(false);
  });

  test("valid password reset uses Better Auth and preserves the reset token", async ({ page }) => {
    await page.route("**/api/auth/reset-password", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: true }),
      }),
    );

    await page.goto("/reset-password?token=test-token");
    await page.getByLabel("New password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Long-secure-Password1!");
    const requestPromise = page.waitForRequest("**/api/auth/reset-password");
    await page.getByRole("button", { name: "Update password" }).click();
    const request = await requestPromise;

    expect(request.postDataJSON()).toEqual({
      newPassword: "Long-secure-Password1!",
      token: "test-token",
    });
    await expect(page.locator("p.auth-feedback:not(.auth-feedback--error)")).toContainText("Your password has been updated.");
  });

  test("unverified account can use the login flow and password visibility control", async ({ page }) => {
    let requestCount = 0;
    await page.route("**/api/auth/sign-in/email", async (route) => {
      requestCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          token: "test-session",
          user: { id: "test-member", emailVerified: false },
        }),
      });
    });
    await page.route("**/dashboard**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<main>Dashboard</main>" }),
    );

    await page.goto("/login");
    await page.getByLabel("Email address").fill("member@example.com");
    const password = page.getByLabel("Password", { exact: true });
    await password.fill("valid-password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");

    const requestPromise = page.waitForRequest("**/api/auth/sign-in/email");
    await page.getByRole("button", { name: "Sign in" }).click();
    const request = await requestPromise;
    await expect(page.getByRole("button", { name: "Please wait…" })).toBeDisabled();
    await page.locator("form").evaluate((form) => (form as HTMLFormElement).requestSubmit());
    expect(request.postDataJSON()).toEqual({
      email: "member@example.com",
      password: "valid-password",
    });
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(requestCount).toBe(1);
  });

  test("invalid email is shown inline and is not submitted", async ({ page }) => {
    let submitted = false;
    await page.route("**/api/auth/sign-in/email", async (route) => {
      submitted = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await page.goto("/login");
    await page.getByLabel("Email address").fill("not-an-email");
    await page.getByLabel("Password", { exact: true }).fill("any-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    expect(submitted).toBe(false);
  });

  test("shows generic password recovery confirmation", async ({ page }) => {
    await page.route("**/api/auth/request-password-reset", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: true }),
      }),
    );

    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill("member@example.com");
    await page.getByRole("button", { name: "Send reset link" }).click();

    await expect(page.locator("p.auth-feedback:not(.auth-feedback--error)")).toContainText(
      "If an account matches that address, a password reset email has been sent.",
    );
  });

  test("resends email verification through the existing Better Auth flow", async ({ page }) => {
    await page.route("**/api/auth/send-verification-email", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: true }),
      }),
    );

    await page.goto("/verify-email");
    await page.getByLabel("Email address").fill("member@example.com");
    await page.getByRole("button", { name: "Resend verification email" }).click();

    await expect(page.locator("p.auth-feedback:not(.auth-feedback--error)")).toContainText("If the address needs verification");
  });

  test("prompts for an authenticator code after a two-factor challenge", async ({ page }) => {
    await page.route("**/api/auth/sign-in/email", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ twoFactorRedirect: true, twoFactorMethods: ["totp"] }),
      }),
    );

    await page.goto("/login");
    await page.getByLabel("Email address").fill("manager@example.com");
    await page.getByLabel("Password", { exact: true }).fill("valid-password-value");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByLabel("Authenticator code")).toBeVisible();
    await expect(page.getByRole("button", { name: "Verify and continue" })).toBeVisible();
  });
});
