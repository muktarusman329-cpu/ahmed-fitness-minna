import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  mails: [] as Array<Record<string, unknown>>,
  transportConfigs: [] as Array<Record<string, unknown>>,
  failHost: "",
}));

vi.mock("nodemailer", () => ({
  default: {
    createTransport: (config: Record<string, unknown>) => {
      state.transportConfigs.push(config);
      return {
        sendMail: async (mail: Record<string, unknown>) => {
          if (config.host === state.failHost) throw new Error("smtp unavailable");
          state.mails.push(mail);
          return { messageId: "test-message" };
        },
      };
    },
  },
}));

const smtpKeys = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "SMTP_PASS",
  "SMTP_FROM",
  "SMTP_FROM_EMAIL",
  "SMTP_FROM_NAME",
] as const;
const originalValues: Record<string, string | undefined> = Object.fromEntries(
  smtpKeys.map((key) => [key, process.env[key]]),
);

function clearSmtpEnv(): void {
  for (const key of smtpKeys) delete process.env[key];
}

function useSandboxEnv(overrides: Record<string, string | undefined> = {}): void {
  vi.stubEnv("NODE_ENV", "development");
  process.env.SMTP_HOST = "sandbox.smtp.mailtrap.io";
  process.env.SMTP_PORT = "2525";
  process.env.SMTP_USER = "sandbox-user";
  process.env.SMTP_PASSWORD = "canonical-secret";
  process.env.SMTP_FROM = "gym@example.test";
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

async function mailer() {
  return import("@/lib/auth-email");
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  clearSmtpEnv();
  state.mails = [];
  state.transportConfigs = [];
  state.failHost = "";
});

afterEach(() => {
  vi.unstubAllEnvs();
  for (const key of smtpKeys) {
    const originalValue = originalValues[key];
    if (originalValue === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originalValue;
    }
  }
});

describe("authentication email configuration", () => {
  it("reports unavailable when SMTP configuration is incomplete", async () => {
    const { isAuthEmailConfigured } = await mailer();
    expect(isAuthEmailConfigured()).toBe(false);
  });

  it("reports available only when all valid SMTP settings are present", async () => {
    useSandboxEnv();
    const { isAuthEmailConfigured } = await mailer();
    expect(isAuthEmailConfigured()).toBe(true);

    process.env.SMTP_PORT = "70000";
    expect(isAuthEmailConfigured()).toBe(false);
  });

  it("accepts the provider aliases when the canonical names are absent", async () => {
    useSandboxEnv({ SMTP_PASSWORD: undefined, SMTP_FROM: undefined });
    process.env.SMTP_PASS = "alias-secret";
    process.env.SMTP_FROM_EMAIL = "gym@example.test";
    const { isAuthEmailConfigured, readAuthEmailSettings } = await mailer();

    expect(isAuthEmailConfigured()).toBe(true);
    expect(readAuthEmailSettings()).toMatchObject({
      password: "alias-secret",
      from: "gym@example.test",
    });
  });

  it("keeps the canonical names in charge when both spellings are set", async () => {
    useSandboxEnv({ SMTP_PASS: "alias-secret", SMTP_FROM_EMAIL: "other@example.test" });
    const { readAuthEmailSettings } = await mailer();

    expect(readAuthEmailSettings()).toMatchObject({
      password: "canonical-secret",
      from: "gym@example.test",
    });
  });

  it("composes the display name with a bare address", async () => {
    useSandboxEnv({ SMTP_FROM_NAME: "Lamar Fitness" });
    const { readAuthEmailSettings } = await mailer();

    expect(readAuthEmailSettings().from).toBe('"Lamar Fitness" <gym@example.test>');
  });

  it("leaves an already-formatted from value alone", async () => {
    useSandboxEnv({
      SMTP_FROM: "LAMAR FITNESS <gym@example.test>",
      SMTP_FROM_NAME: "Lamar Fitness",
    });
    const { readAuthEmailSettings } = await mailer();

    expect(readAuthEmailSettings().from).toBe("LAMAR FITNESS <gym@example.test>");
  });

  it("strips header separators from a display name", async () => {
    useSandboxEnv({ SMTP_FROM_NAME: 'Bad"name\r\nBcc: hidden' });
    const { readAuthEmailSettings } = await mailer();
    const from = readAuthEmailSettings().from ?? "";

    expect(from).toBe('"BadnameBcc: hidden" <gym@example.test>');
    expect(from).not.toMatch(/[\r\n]/);
    // Only the pair wrapping the display name survives.
    expect(from.split("").filter((character) => character === '"')).toHaveLength(2);
  });

  it("names the settings it needs when delivery is unconfigured", async () => {
    const { sendAuthEmail } = await mailer();

    await expect(
      sendAuthEmail({ to: "member@example.test", subject: "s", text: "t" }),
    ).rejects.toThrow(/SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM/);
  });
});

describe("sandbox detection", () => {
  it("recognises hosts that cannot deliver to a real mailbox", async () => {
    const { isSandboxSmtpHost } = await mailer();

    for (const host of [
      "sandbox.smtp.mailtrap.io",
      "smtp.mailtrap.io",
      "localhost",
      "127.0.0.1",
    ]) {
      expect(isSandboxSmtpHost(host)).toBe(true);
    }
    for (const host of [
      "live.smtp.mailtrap.io",
      "smtp.googleapis.com",
      "mail.gym.example.test",
    ]) {
      expect(isSandboxSmtpHost(host)).toBe(false);
    }
  });

  it("warns once while development sends through a live relay", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    useSandboxEnv({ SMTP_HOST: "smtp.gym.example.test" });
    const { sendAuthEmail } = await mailer();

    await sendAuthEmail({ to: "member@example.test", subject: "s", text: "t" });
    await sendAuthEmail({ to: "member@example.test", subject: "s", text: "t" });

    expect(error.mock.calls.filter(([line]) => String(line).includes("not a sandbox"))).toHaveLength(1);
    error.mockRestore();
  });

  it("stays quiet when development uses the Mailtrap sandbox", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    useSandboxEnv();
    const { sendAuthEmail } = await mailer();

    await sendAuthEmail({ to: "member@example.test", subject: "s", text: "t" });

    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("delivery", () => {
  it("sends the html body together with its text fallback", async () => {
    useSandboxEnv({ SMTP_FROM_NAME: "Lamar Fitness" });
    const { sendAuthEmail } = await mailer();

    await sendAuthEmail({
      to: "member@example.test",
      subject: "Welcome",
      text: "Sign in: https://gym.example.test/login",
      html: "<!DOCTYPE html><p>Sign in</p>",
    });

    expect(state.mails).toEqual([
      {
        from: '"Lamar Fitness" <gym@example.test>',
        to: "member@example.test",
        subject: "Welcome",
        text: "Sign in: https://gym.example.test/login",
        html: "<!DOCTYPE html><p>Sign in</p>",
      },
    ]);
  });

  it("omits an empty html part instead of sending it", async () => {
    useSandboxEnv();
    const { sendAuthEmail } = await mailer();

    await sendAuthEmail({ to: "member@example.test", subject: "s", text: "t" });

    expect(Object.keys(state.mails[0] ?? {})).not.toContain("html");
  });

  it("uses port 465 for implicit TLS and STARTTLS for every other port", async () => {
    useSandboxEnv({ SMTP_PORT: "465" });
    const starttlsMailer = await mailer();
    await starttlsMailer.sendAuthEmail({ to: "a@example.test", subject: "s", text: "t" });

    vi.resetModules();
    useSandboxEnv({ SMTP_PORT: "587" });
    const startTlsMailer = await mailer();
    await startTlsMailer.sendAuthEmail({ to: "a@example.test", subject: "s", text: "t" });

    expect(state.transportConfigs[0]).toMatchObject({ port: 465, secure: true, requireTLS: false });
    expect(state.transportConfigs[1]).toMatchObject({ port: 587, secure: false, requireTLS: true });
  });

  it("reuses one transport per settings and rebuilds when the host changes", async () => {
    useSandboxEnv();
    const { sendAuthEmail } = await mailer();

    await sendAuthEmail({ to: "a@example.test", subject: "s", text: "t" });
    await sendAuthEmail({ to: "b@example.test", subject: "s", text: "t" });
    expect(state.transportConfigs).toHaveLength(1);

    process.env.SMTP_HOST = "smtp.other.example.test";
    await sendAuthEmail({ to: "c@example.test", subject: "s", text: "t" });
    expect(state.transportConfigs).toHaveLength(2);
  });

  it("reports configuration problems through the startup assertion", async () => {
    const { assertEmailDeliveryConfigured } = await mailer();
    expect(() => assertEmailDeliveryConfigured()).toThrow();

    useSandboxEnv();
    expect(() => assertEmailDeliveryConfigured()).not.toThrow();
  });

  it("swallows a mailer outage instead of failing the action it describes", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    useSandboxEnv();
    state.failHost = "sandbox.smtp.mailtrap.io";
    const { trySendAuthEmail } = await mailer();

    const delivered = await trySendAuthEmail({
      to: "member@example.test",
      subject: "s",
      text: "t",
    });

    expect(delivered).toBe(false);
    expect(error).toHaveBeenCalledWith("Email delivery failed:", "Error");
    error.mockRestore();
  });

  it("reports success when the notification reaches the transport", async () => {
    useSandboxEnv();
    const { trySendAuthEmail } = await mailer();

    await expect(
      trySendAuthEmail({ to: "member@example.test", subject: "s", text: "t" }),
    ).resolves.toBe(true);
  });
});
