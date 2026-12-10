import {
  expect as baseExpect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const expect = baseExpect.configure({ timeout: 30_000 });

const mailDir = process.env.DEMO_MAIL_DIR ?? "";
const authEnabled = process.env.SKELETON_HARNESS_AUTH === "1";

test.skip(
  !authEnabled || !mailDir,
  "Set SKELETON_HARNESS_AUTH=1 and DEMO_MAIL_DIR to a directory holding a local SMTP capture, so the invitation mail can be read without sending anything.",
);

const OWNER_EMAIL = process.env.DEMO_OWNER_EMAIL ?? "demo.owner@sample.ahmedfitness.example";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Long-secure-Password1!";
const ACTIVATION_PASSWORD = process.env.DEMO_ACTIVATION_PASSWORD ?? "Desk-activation-2026!";
const inviteEmail = `e2e.reception.${Date.now()}@sample.ahmedfitness.example`;
const inviteName = "E2e Reception";

const stateDir = path.resolve(".playwright-artifacts/reception-activation");
mkdirSync(stateDir, { recursive: true });

/*
 * These four tests are one journey that hands state forward — the link found in
 * the invitation mail is what the next test opens — so they must run in order in
 * a single worker. Split across workers, each copy of this module mints its own
 * invite address and the later tests chase an account that was never created.
 */
test.describe.configure({ mode: "serial" });

type Mail = { file: string; text: string };

/**
 * The capture is quoted-printable: `=\r\n` is a soft break, and a literal `=` —
 * the one in `?token=` — travels as `=3D`. Folding the breaks without decoding
 * the escapes hands back a token with the next two characters glued onto it, so
 * an activation that works in a real mail client fails here.
 */
function decodeQuotedPrintable(text: string): string {
  return text
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function readMail(): Mail[] {
  return readdirSync(mailDir)
    .filter((file) => file.endsWith(".eml"))
    .map((file) => ({
      file,
      text: decodeQuotedPrintable(readFileSync(path.join(mailDir, file), "utf8")),
    }));
}

function addressedTo(mail: Mail, address: string): boolean {
  return new RegExp(`^to:\\s*<?${address.replace(/\./g, "\\.")}`, "im").test(mail.text);
}

let ownerState = "";

/**
 * A dev server answers the first request for a route it is still rebuilding after
 * a server-side edit with its own 404 page, which looks exactly like a rejected
 * credential. Establishing the Owner session through the same endpoint the form
 * uses, and retrying only while the answer is that page, keeps a compile race from
 * being reported as an account failure — a wrong password still fails here.
 */
test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    let status = 404;
    for (let attempt = 0; attempt < 5 && status !== 200; attempt += 1) {
      const response = await page.request.post("/api/auth/sign-in/email", {
        data: { email: OWNER_EMAIL, password: DEMO_PASSWORD },
      });
      status = response.status();
      if (status !== 200) await page.waitForTimeout(5_000);
    }
    expect(status, `the owner account did not sign in (HTTP ${status})`).toBe(200);
    ownerState = path.join(stateDir, "owner.json");
    await context.storageState({ path: ownerState });
  } finally {
    await context.close().catch(() => {});
  }
});

async function openOwner(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: ownerState, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  return { context, page };
}

function staffCard(page: Page) {
  return page.locator(".people-staff-card").filter({ hasText: inviteEmail });
}

/**
 * The invitation form lives inside a client component, so a click that arrives
 * before hydration opens nothing and is simply lost. The toggle is matched by the
 * bar it sits in rather than by its label, because opening the panel renames it to
 * "Close" — and the form's own submit button carries the label it started with.
 */
async function openInvitePanel(page: Page): Promise<void> {
  const toggle = page.locator(".admin-inline-action__bar > button");
  await expect(toggle).toBeVisible();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await toggle.click();
    if ((await toggle.getAttribute("aria-expanded")) === "true") return;
    await page.waitForLoadState("networkidle");
  }
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
}

let activationLink = "";

test("one invitation, one email, and no password inside it", async ({ browser }) => {
  test.setTimeout(240_000);
  const { context, page } = await openOwner(browser);
  try {
    const before = readMail().filter((mail) => addressedTo(mail, inviteEmail)).length;
    expect(before).toBe(0);

    await page.goto("/admin/staff", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Staff management" })).toBeVisible();
    // The invitation form sits behind a disclosure, so only the toggle exists yet.
    await openInvitePanel(page);
    await expect(
      page.getByText("The invitation email carries one activation link, and no password is ever sent."),
    ).toBeVisible();

    const form = page.locator("form.people-form--compact");
    await form.locator('input[name="name"]').fill(inviteName);
    await form.locator('input[name="email"]').fill(inviteEmail);
    await form.locator('select[name="role"]').selectOption("Reception");
    await form.getByRole("button", { name: /invite staff/i }).click();

    await expect(
      page.getByText("Staff invitation sent. They receive one email with an activation link."),
    ).toBeVisible();

    // The Owner sees the account waiting for activation, not half-created.
    await expect(staffCard(page).locator(".people-status").first()).toContainText(/Invitation pending/i);

    let received: Mail[] = [];
    await expect
      .poll(
        async () => {
          received = readMail().filter((mail) => addressedTo(mail, inviteEmail));
          return received.length;
        },
        { timeout: 60_000 },
      )
      .toBe(1);

    const mail = received[0]!.text;
    expect(mail).toMatch(/Subject: .*activate.*receptionist/i);
    expect(mail).toMatch(/Receptionist/);
    // The message tells the invitee what to do and where they end up.
    expect(mail).toMatch(/choose your own password to activate it/i);
    expect(mail).toMatch(/go straight to the check-in desk/i);
    const link = mail.match(/\/activate\?token=([A-Za-z0-9_-]+)/);
    expect(link, "the activation link is missing from the mail").not.toBeNull();
    activationLink = `/activate?token=${link![1]}`;

    // Nothing resembling a credential may travel in the message.
    expect(mail).not.toMatch(/your password is|initial password|temp(orary)? password is/i);
    expect(mail).not.toMatch(/\$2[aby]\$|scrypt:|BEGIN (RSA |)PRIVATE KEY/);
  } finally {
    await context.close();
  }
});

test("the link sets a password the gym cannot see and hands over to sign-in", async ({ browser }) => {
  test.skip(!activationLink, "the invitation test did not produce a link");
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(activationLink, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Choose your password." })).toBeVisible();
    await expect(page.getByText(/nobody else can see or choose it for you/i)).toBeVisible();
    await expect(page.getByText(/Nobody at the gym can see/)).toBeVisible();

    // Both fields are controlled, so the form has to be live before typing.
    await page.waitForLoadState("networkidle");
    await page.locator("#activate-password").fill(ACTIVATION_PASSWORD);
    await page.locator("#activate-confirm-password").fill(ACTIVATION_PASSWORD);
    await page.getByRole("button", { name: /activate my account/i }).click();

    await expect(page.getByText("Your account is active.")).toBeVisible();
    // A spent link shows the next step instead of pretending to sign anybody in:
    // opening it proves the mailbox, the password proves the person.
    await expect(
      page.getByText("This link has now been used and cannot activate anything again."),
    ).toBeVisible();
    await page.getByRole("link", { name: "Continue to sign in" }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 90_000 });
  } finally {
    await context.close();
  }
});

test("activation is not announced as a password change, and the Owner sees it accepted", async ({ browser }) => {
  test.setTimeout(240_000);
  const mails = readMail().filter((mail) => addressedTo(mail, inviteEmail));
  expect(mails.length).toBe(1);
  expect(mails.some((mail) => /password was changed/i.test(mail.text))).toBe(false);

  const { context, page } = await openOwner(browser);
  try {
    await page.goto("/admin/staff", { waitUntil: "domcontentloaded" });
    const card = staffCard(page);
    await expect(card.locator(".people-status").first()).toContainText(/Active/i);
    await expect(card.getByText(/Invitation accepted · sent /)).toBeVisible();
    // No resend is offered any more: the one link has been spent.
    await expect(card.getByRole("button", { name: /resend invitation/i })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("the activated account signs in with the password it chose", async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle");
    await page.locator("#login-email").fill(inviteEmail);
    await page.locator("#login-password").fill(ACTIVATION_PASSWORD);
    await expect(page.locator("#login-email")).toHaveValue(inviteEmail);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/reception/, { timeout: 90_000 });
    // The role, not the browser, chose this screen.
    await expect(page.locator("#reception-title")).toHaveText("Member check-in");
    await expect(page.getByRole("heading", { name: "Scan a member’s pass" })).toBeVisible();
  } finally {
    await context.close();
  }
});
