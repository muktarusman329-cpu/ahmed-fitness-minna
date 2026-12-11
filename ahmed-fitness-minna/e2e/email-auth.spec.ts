import { expect, test, type Page, type Route } from "@playwright/test";

const OTP_SEND = "**/api/auth/two-factor/send-otp*";
const OTP_VERIFY = "**/api/auth/two-factor/verify-otp*";
const VERIFY_LINK = "**/api/auth/verify-email*";
const DASHBOARD = "**/dashboard**";

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

async function stubDashboard(page: Page) {
  await page.route(DASHBOARD, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<main>Member dashboard</main>",
    }),
  );
}

/** Reaches the email-code challenge by answering the credentials step. */
async function startEmailCodeChallenge(page: Page) {
  await page.route("**/api/auth/sign-in/email", (route) =>
    json(route, 200, { twoFactorRedirect: true, twoFactorMethods: ["otp"] }),
  );
  await page.goto("/login");
  await page.getByLabel("Email address").fill("member@example.com");
  await page.getByLabel("Password", { exact: true }).fill("valid-password");
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function fillCode(page: Page, code: string) {
  for (let index = 0; index < code.length; index += 1) {
    await page.getByLabel(`Digit ${index + 1} of 6`).fill(code[index]);
  }
}

test.describe("email verification", () => {
  test("registration stops at the verification screen until the link is clicked", async ({ page }) => {
    let submitted = false;
    await page.route("**/api/auth/sign-up/email", (route) => {
      submitted = true;
      return json(route, 200, { token: null, user: { id: "new-member", emailVerified: false } });
    });
    await stubDashboard(page);

    // Settled before typing: the fields are controlled state, so a pre-hydration fill is wiped.
    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#register-email", { state: "visible", timeout: 20_000 });
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Email address").fill("ada@example.com");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByLabel("Password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByRole("button", { name: "Create member account" }).click();

    await expect(
      page.getByText("Almost there. We sent a verification link to your email address."),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the verification page" })).toHaveAttribute(
      "href",
      "/verify-email",
    );
    await expect(page.getByText(/It stays usable for a day and can only be used once/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Resend the link" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create member account" })).toHaveCount(0);
    await expect(page).toHaveURL(/\/register$/);
    expect(submitted).toBe(true);
  });

  test("sign-in refuses an unverified address and points at the link", async ({ page }) => {
    await page.route("**/api/auth/sign-in/email", (route) =>
      json(route, 401, { code: "EMAIL_NOT_VERIFIED", message: "Email not verified" }),
    );
    await stubDashboard(page);

    await page.goto("/login");
    await page.getByLabel("Email address").fill("member@example.com");
    await page.getByLabel("Password", { exact: true }).fill("valid-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(
      page.getByText("Your email address is not verified yet. Open the link we sent you."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open or resend your verification email" }),
    ).toHaveAttribute("href", "/verify-email");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("a fresh link verifies the address and leaves the token out of the address bar", async ({ page }) => {
    let requestedWith = "";
    await page.route(VERIFY_LINK, async (route) => {
      requestedWith = new URL(route.request().url()).searchParams.get("token") ?? "";
      await new Promise((resolve) => setTimeout(resolve, 500));
      await json(route, 200, { status: true });
    });

    await page.goto("/verify-email?token=fresh-token-value");

    await expect(page.getByText("Verifying your email address…")).toBeVisible();
    await expect(
      page.getByText("Your email address is verified. You can now sign in and use every part of your account."),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/verify-email$/);
    await expect(page.getByRole("link", { name: "Continue to sign in" })).toHaveAttribute("href", "/login");
    expect(requestedWith).toBe("fresh-token-value");
  });

  test("an expired link explains itself and offers a new one", async ({ page }) => {
    await page.route(VERIFY_LINK, (route) =>
      json(route, 401, { code: "TOKEN_EXPIRED", message: "Token expired" }),
    );

    await page.goto("/verify-email?token=old-token-value");

    await expect(page.getByText("That link has expired.")).toBeVisible();
    await expect(page.getByText(/Verification links stay usable for a day/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Resend verification email" })).toBeVisible();
  });

  test("an already-used link is refused instead of reading as a second success", async ({ page }) => {
    await page.route(VERIFY_LINK, (route) =>
      json(route, 401, { code: "TOKEN_ALREADY_USED", message: "This link has already been used" }),
    );

    await page.goto("/verify-email?token=spent-token-value");

    await expect(page.getByText("That link has already been used.")).toBeVisible();
    await expect(
      page.getByText("Your email address is verified. You can now sign in"),
    ).toHaveCount(0);
  });

  test("a resend is answered the same way whatever the account, then waits", async ({ page }) => {
    let sends = 0;
    await page.route("**/api/auth/send-verification-email", (route) => {
      sends += 1;
      return json(route, 200, { status: true });
    });

    await page.goto("/verify-email");
    await page.getByLabel("Email address").fill("member@example.com");
    await page.getByRole("button", { name: "Resend verification email" }).click();

    await expect(
      page.getByText("If the address needs verification, a new link has been sent."),
    ).toBeVisible();
    await expect(page.getByText(/You can request another link in \d+ seconds/)).toBeVisible();
    expect(sends).toBe(1);

    await page.getByRole("button", { name: "Resend verification email" }).click();
    expect(sends).toBe(1);
  });

  test("a refused resend counts down from the server's own window", async ({ page }) => {
    await page.route("**/api/auth/send-verification-email", (route) =>
      json(route, 429, {
        code: "RATE_LIMITED",
        message: "Too many attempts. Please try again later.",
        retryAfterSeconds: 90,
      }),
    );

    await page.goto("/verify-email");
    await page.getByLabel("Email address").fill("member@example.com");
    await page.getByRole("button", { name: "Resend verification email" }).click();

    await expect(page.getByText(/You have asked for too many links/)).toBeVisible();
    await expect(page.getByText(/You can request another link in \d+ seconds/)).toBeVisible();
  });
});

test.describe("email sign-in codes", () => {
  test("asks for a six-digit code and counts the time it stays valid", async ({ page }) => {
    let sends = 0;
    await page.route(OTP_SEND, (route) => {
      sends += 1;
      return json(route, 200, { status: true });
    });
    await stubDashboard(page);
    await startEmailCodeChallenge(page);

    await expect(page.getByLabel("Digit 1 of 6")).toBeEnabled();
    await expect(
      page.getByText("Enter the six-digit code below. It works once and lasts 5 minutes."),
    ).toBeVisible();
    await expect(page.getByRole("timer")).toContainText(/Expires in [45]:\d\d/);
    await expect(page.getByText("3 resends left")).toBeVisible();
    expect(sends).toBe(1);
  });

  test("verifies the code the server accepts", async ({ page }) => {
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    let verifiedCode = "";
    await page.route(OTP_VERIFY, (route) => {
      verifiedCode = String(route.request().postDataJSON()?.code ?? "");
      return json(route, 200, { status: true, token: "session-token" });
    });
    await stubDashboard(page);
    await startEmailCodeChallenge(page);

    await fillCode(page, "491207");
    await page.getByRole("button", { name: "Verify and continue" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    expect(verifiedCode).toBe("491207");
  });

  test("spreads a pasted code across the boxes", async ({ page }) => {
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    await page.route(OTP_VERIFY, (route) => json(route, 200, { status: true }));
    await stubDashboard(page);
    await startEmailCodeChallenge(page);

    await page.getByLabel("Digit 1 of 6").evaluate((node) => {
      const transfer = new DataTransfer();
      transfer.setData("text/plain", "491207");
      node.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: transfer, bubbles: true, cancelable: true }),
      );
    });

    for (let index = 0; index < 6; index += 1) {
      await expect(page.getByLabel(`Digit ${index + 1} of 6`)).toHaveValue("491207"[index]);
    }
    await page.getByRole("button", { name: "Verify and continue" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("refuses a short code before it is sent", async ({ page }) => {
    let attempted = false;
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    await page.route(OTP_VERIFY, (route) => {
      attempted = true;
      return json(route, 200, { status: true });
    });
    await startEmailCodeChallenge(page);

    await fillCode(page, "4912");
    await page.getByRole("button", { name: "Verify and continue" }).click();

    await expect(page.getByText("Enter all six digits of the code.")).toBeVisible();
    expect(attempted).toBe(false);
  });

  test("says a wrong code is wrong and clears the boxes", async ({ page }) => {
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    await page.route(OTP_VERIFY, (route) =>
      json(route, 401, { code: "INVALID_CODE", message: "Invalid code" }),
    );
    await startEmailCodeChallenge(page);

    await fillCode(page, "111111");
    await page.getByRole("button", { name: "Verify and continue" }).click();

    await expect(page.getByText("That code is not correct. Check your email and try again.")).toBeVisible();
    await expect(page.getByLabel("Digit 1 of 6")).toHaveValue("");
    await expect(page.getByLabel("Digit 1 of 6")).toBeEnabled();
  });

  test("retires an expired code instead of accepting another try", async ({ page }) => {
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    await page.route(OTP_VERIFY, (route) =>
      json(route, 401, { code: "OTP_HAS_EXPIRED", message: "OTP has expired" }),
    );
    await startEmailCodeChallenge(page);

    await fillCode(page, "111111");
    await page.getByRole("button", { name: "Verify and continue" }).click();

    await expect(page.getByText("That code has expired. Request a new one.")).toBeVisible();
    await expect(page.getByRole("timer")).toContainText("Code no longer valid");
    await expect(page.getByLabel("Digit 1 of 6")).toBeDisabled();
  });

  test("holds a spent code out of reach and sends the challenge back", async ({ page }) => {
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    await page.route(OTP_VERIFY, (route) =>
      json(route, 401, { code: "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE", message: "Too many attempts" }),
    );
    await startEmailCodeChallenge(page);

    await fillCode(page, "111111");
    await page.getByRole("button", { name: "Verify and continue" }).click();

    await expect(
      page.getByText("Too many attempts with this code. Request a new one to continue."),
    ).toBeVisible();
    await expect(page.getByLabel("Digit 1 of 6")).toBeDisabled();
  });

  test("returns to the password step when the challenge itself has gone", async ({ page }) => {
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    await page.route(OTP_VERIFY, (route) =>
      json(route, 401, { code: "INVALID_TWO_FACTOR_COOKIE", message: "Invalid two factor cookie" }),
    );
    await startEmailCodeChallenge(page);

    await fillCode(page, "111111");
    await page.getByRole("button", { name: "Verify and continue" }).click();

    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Digit 1 of 6")).toHaveCount(0);
  });

  test("locks the next send behind a cooldown the moment a code arrives", async ({ page }) => {
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    await startEmailCodeChallenge(page);

    await expect(page.getByRole("timer")).toContainText("Expires in");
    const resend = page.getByRole("button", { name: /Send a new code/ });
    await expect(resend).toBeDisabled();
    await expect(resend).toHaveText(/Send a new code in (30|29)s/);
  });

  test("reports a delivery limit using the window the server asked for", async ({ page }) => {
    await page.route(OTP_SEND, (route) =>
      json(route, 429, {
        code: "RATE_LIMITED",
        message: "Too many attempts. Please try again later.",
        retryAfterSeconds: 45,
      }),
    );
    await startEmailCodeChallenge(page);

    await expect(page.getByText(/You have requested codes too quickly/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Send a new code/ })).toHaveText(
      /Send a new code in (45|44)s/,
    );
    await expect(page.getByLabel("Digit 1 of 6")).toBeDisabled();
    await expect(page.getByRole("timer")).toContainText("No active code");
  });

  test("offers an authenticator route for an account that uses one", async ({ page }) => {
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    await startEmailCodeChallenge(page);

    await expect(page.getByRole("timer")).toContainText("Expires in");
    await page.getByRole("button", { name: "Use an authenticator or backup code" }).click();

    await expect(page.getByLabel("Authenticator code")).toBeVisible();
    await expect(page.getByLabel("Digit 1 of 6")).toHaveCount(0);
  });

  test("keeps the authenticator challenge first when both factors are enrolled", async ({ page }) => {
    await page.route("**/api/auth/sign-in/email", (route) =>
      json(route, 200, { twoFactorRedirect: true, twoFactorMethods: ["totp", "otp"] }),
    );

    await page.goto("/login");
    await page.getByLabel("Email address").fill("manager@example.com");
    await page.getByLabel("Password", { exact: true }).fill("valid-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByLabel("Authenticator code")).toBeVisible();
    await expect(page.getByLabel("Digit 1 of 6")).toHaveCount(0);
  });

  test("tells a staff account that codes are not available for it", async ({ page }) => {
    await page.route(OTP_SEND, (route) =>
      json(route, 403, { code: "MFA_METHOD_NOT_ALLOWED", message: "This account must use an authenticator app." }),
    );
    await startEmailCodeChallenge(page);

    await expect(
      page.getByText("This account uses an authenticator app. Continue with your app instead."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Use an authenticator or backup code" }).click();
    await expect(page.getByLabel("Authenticator code")).toBeVisible();
  });

  test("stays usable and uncluttered on a small phone screen", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.route(OTP_SEND, (route) => json(route, 200, { status: true }));
    await startEmailCodeChallenge(page);

    await expect(page.getByRole("timer")).toContainText("Expires in");
    await expect(page.getByLabel("Digit 6 of 6")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    const box = await page.getByLabel("Digit 1 of 6").boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(30);
  });
});
