import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixtures = vi.hoisted(() => ({
  user: null as null | { id: string; name: string; email: string; twoFactorEnabled: boolean },
  assignment: null as null | {
    gymId: string;
    userId: string;
    role: "Owner" | "Administrator";
    permissions: string[];
    assignedBy: string | null;
    assignedAt: Date;
    updatedAt: Date;
    suspendedAt?: Date;
  },
  snapshot: null as null | { settings: unknown; revision: number; updatedAt: string | null },
  secondFactorMethod: "totp" as "totp" | "otp" | null,
}));

vi.mock("@/lib/auth", () => ({
  getAuth: () => ({
    api: {
      getSession: async () => fixtures.user ? { user: fixtures.user } : null,
    },
  }),
  getAuthBaseURL: () => "http://127.0.0.1:3000",
}));

vi.mock("@/server/identity", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/identity")>();
  return {
    ...actual,
    getRoleAssignment: vi.fn(async () => fixtures.assignment),
    writeAuditEntry: vi.fn(async () => undefined),
  };
});

// A privileged session's second factor comes from the authenticator enrolment,
// so the policy read is stubbed alongside the session it describes.
vi.mock("@/server/two-factor-policy", () => ({
  resolveSecondFactorMethod: async () => fixtures.secondFactorMethod,
  canUseEmailOtp: (role: "Owner" | "Administrator" | null | undefined) =>
    role !== "Owner" && role !== "Administrator",
}));

vi.mock("@/server/shared-rate-limit", () => ({
  checkSharedRateLimit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })),
}));

vi.mock("@/server/gym-settings", () => ({
  getGymSettings: vi.fn(async () => fixtures.snapshot),
  saveGymSettings: vi.fn(async (settings: unknown, expectedRevision: number) => {
    if (!fixtures.snapshot || fixtures.snapshot.revision !== expectedRevision) return null;
    fixtures.snapshot = {
      settings,
      revision: expectedRevision + 1,
      updatedAt: "2026-12-02T12:00:00.000Z",
    };
    return fixtures.snapshot;
  }),
}));

import { GET, PATCH } from "@/app/api/admin/settings/route";
import { settingsFromConfig } from "@/config/gym-settings";
import { gymConfigSchema } from "@/config/schema";
import { rawConfig } from "../../../../../gym.config";
import { getContent } from "@/server/content";

const initialSettings = settingsFromConfig(gymConfigSchema.parse(rawConfig));
const originalEnv = {
  authURL: process.env.BETTER_AUTH_URL,
  siteURL: process.env.NEXT_PUBLIC_SITE_URL,
  mfaEnforcement: process.env.AUTH_MFA_ENFORCEMENT_ENABLED,
};

function assignRole(role: "Owner" | "Administrator", permissions: string[] = []) {
  fixtures.user = {
    id: "fixture-user-id",
    name: "Settings test",
    email: "settings-test@example.invalid",
    twoFactorEnabled: true,
  };
  fixtures.assignment = {
    gymId: "primary",
    userId: fixtures.user.id,
    role,
    permissions,
    assignedBy: null,
    assignedAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
}

function patchRequest(settings: typeof initialSettings, origin = "http://127.0.0.1:3000") {
  return new Request("http://127.0.0.1:3000/api/admin/settings", {
    method: "PATCH",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ revision: 0, settings }),
  });
}

beforeEach(() => {
  fixtures.user = null;
  fixtures.assignment = null;
  fixtures.snapshot = { settings: initialSettings, revision: 0, updatedAt: null };
  fixtures.secondFactorMethod = "totp";
  process.env.BETTER_AUTH_URL = "";
  process.env.NEXT_PUBLIC_SITE_URL = "https://localhost:3000";
  process.env.AUTH_MFA_ENFORCEMENT_ENABLED = "true";
});

afterEach(() => {
  if (originalEnv.authURL === undefined) delete process.env.BETTER_AUTH_URL;
  else process.env.BETTER_AUTH_URL = originalEnv.authURL;

  if (originalEnv.siteURL === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalEnv.siteURL;

  if (originalEnv.mfaEnforcement === undefined) delete process.env.AUTH_MFA_ENFORCEMENT_ENABLED;
  else process.env.AUTH_MFA_ENFORCEMENT_ENABLED = originalEnv.mfaEnforcement;
});

describe("admin settings API authorization and persistence", () => {
  it("allows an MFA-enabled Owner to save, reload, and publish validated settings", async () => {
    assignRole("Owner");
    const updatedSettings = {
      ...initialSettings,
      brand: { ...initialSettings.brand, name: "Temporary settings fixture" },
    };

    const saveResponse = await PATCH(patchRequest(updatedSettings));
    expect(saveResponse.status).toBe(200);
    expect((await saveResponse.json()).settings.brand.name).toBe("Temporary settings fixture");

    const reloadResponse = await GET(new Request("http://127.0.0.1:3000/api/admin/settings"));
    expect(reloadResponse.status).toBe(200);
    const reloaded = await reloadResponse.json();
    expect(reloaded.settings.brand.name).toBe("Temporary settings fixture");

    const publicContent = await getContent();
    expect(publicContent.brand.name).toBe("Temporary settings fixture");
    expect(fixtures.snapshot?.revision).toBe(1);
  });

  it("returns 401 without a session and blocks administrators missing settings permission", async () => {
    const unauthenticated = await PATCH(patchRequest(initialSettings));
    expect(unauthenticated.status).toBe(401);

    assignRole("Administrator");
    const manager = await PATCH(patchRequest(initialSettings));
    expect(manager.status).toBe(403);
    expect((await manager.json()).message).toBe("You do not have permission.");
  });

  it("lets settings:read view settings but not save them", async () => {
    assignRole("Administrator", ["settings:read"]);

    const readResponse = await GET(new Request("http://127.0.0.1:3000/api/admin/settings"));
    expect(readResponse.status).toBe(200);
    expect((await readResponse.json()).revision).toBe(0);

    const writeResponse = await PATCH(patchRequest(initialSettings));
    expect(writeResponse.status).toBe(403);
    expect((await writeResponse.json()).message).toBe("You do not have permission.");
    expect(fixtures.snapshot?.revision).toBe(0);
  });

  it("lets settings:write view settings as well", async () => {
    assignRole("Administrator", ["settings:write"]);

    const readResponse = await GET(new Request("http://127.0.0.1:3000/api/admin/settings"));

    expect(readResponse.status).toBe(200);
  });

  it("rejects untrusted origins and Owners without MFA", async () => {
    assignRole("Owner");
    const untrustedOrigin = await PATCH(
      patchRequest(initialSettings, "http://127.0.0.1.evil:3000"),
    );
    expect(untrustedOrigin.status).toBe(403);
    expect((await untrustedOrigin.json()).message).toBe("Untrusted request origin.");

    fixtures.user!.twoFactorEnabled = false;
    const missingMfa = await PATCH(patchRequest(initialSettings));
    expect(missingMfa.status).toBe(403);
    expect((await missingMfa.json()).message).toBe("Complete multi-factor authentication setup first.");
  });

  it("refuses a privileged account whose only second factor is an emailed code", async () => {
    assignRole("Owner");
    fixtures.secondFactorMethod = "otp";

    const response = await GET(new Request("http://127.0.0.1:3000/api/admin/settings"));

    expect(response.status).toBe(403);
    expect((await response.json()).message).toBe(
      "Complete multi-factor authentication setup first.",
    );
  });

  it("allows an Owner without MFA when development enforcement is disabled", async () => {
    process.env.AUTH_MFA_ENFORCEMENT_ENABLED = "false";
    assignRole("Owner");
    fixtures.user!.twoFactorEnabled = false;

    const response = await PATCH(patchRequest(initialSettings));

    expect(response.status).toBe(200);
  });

});
