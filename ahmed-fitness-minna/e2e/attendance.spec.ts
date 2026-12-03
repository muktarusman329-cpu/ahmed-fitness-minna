import { expect, test } from "@playwright/test";

test.describe("attendance access boundaries", () => {
  test("requires authentication for member and staff attendance endpoints", async ({ request }) => {
    const memberHistory = await request.get("/api/member/attendance");
    const memberPass = await request.get("/api/member/attendance/pass");
    const staffRecords = await request.get("/api/attendance");
    const qrCheckIn = await request.post("/api/reception/attendance/scan", {
      data: { passCode: `AFM1.${"a".repeat(43)}` },
    });
    const manualCheckIn = await request.post("/api/reception/attendance/manual", {
      data: { memberNumber: "AF-000001" },
    });

    expect(memberHistory.status()).toBe(401);
    expect(memberPass.status()).toBe(401);
    expect(staffRecords.status()).toBe(401);
    expect(qrCheckIn.status()).toBe(401);
    expect(manualCheckIn.status()).toBe(401);
  });

  test("redirects an unauthenticated visitor away from the reception workspace", async ({ page }) => {
    await page.goto("/reception");
    await expect(page).toHaveURL(/\/login/);
  });

  test("protects all member workspace pages from unauthenticated access", async ({ page }) => {
    for (const route of [
      "/account",
      "/membership",
      "/membership/return",
      "/account/access",
      "/account/profile",
      "/account/security",
    ]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });
});
