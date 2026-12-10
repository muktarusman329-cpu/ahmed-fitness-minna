import { expect, test } from "@playwright/test";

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

    await page.goto("/register");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Email address").fill("ada@example.com");
    await page.getByLabel("Password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Long-secure-Password1!");

    const requestPromise = page.waitForRequest("**/api/auth/sign-up/email");
    await page.getByRole("button", { name: "Create member account" }).click();
    const request = await requestPromise;
    const dashboardUrl = new URL("/dashboard", page.url()).href;

    expect(request.postDataJSON()).toEqual({
      name: "Ada Okafor",
      email: "ada@example.com",
      password: "Long-secure-Password1!",
      callbackURL: dashboardUrl,
    });
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("does not submit an 8-to-11 character password under the existing server policy", async ({ page }) => {
    let submitted = false;
    await page.route("**/api/auth/sign-up/email", async (route) => {
      submitted = true;
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await page.goto("/register");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Email address").fill("ada@example.com");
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

    await page.goto("/register");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Email address").fill("ada@example.com");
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

    await page.goto("/register");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Email address").fill("ada@example.com");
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

    await page.goto("/register");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Email address").fill("ada@example.com");
    await page.getByLabel("Password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Different-secure-Password1!");
    await page.getByRole("button", { name: "Create member account" }).click();

    await expect(page.getByText("Passwords do not match.")).toBeVisible();
    expect(submitted).toBe(false);
  });

  test("password visibility controls work on registration", async ({ page }) => {
    await page.goto("/register");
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
