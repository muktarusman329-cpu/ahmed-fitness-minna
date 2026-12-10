import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

type AuthEmail = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

type AuthEmailSettings = {
  host?: string;
  port: number;
  user?: string;
  password?: string;
  from?: string;
};

type ConfiguredAuthEmailSettings = {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
};

let cachedTransport: { key: string; transporter: Transporter } | undefined;
let liveRelayWarned = false;

function trimmedEnv(name: string): string | undefined {
  const value = process.env[name];
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * `SMTP_PASSWORD` and `SMTP_FROM` are this project's canonical names; `SMTP_PASS`
 * and `SMTP_FROM_EMAIL` are accepted as aliases so a hosted-provider snippet (for
 * example Mailtrap's) can be pasted as-is. The canonical name always wins and
 * secrets are never trimmed, because a trailing space can be part of a password.
 */
export function readAuthEmailSettings(): AuthEmailSettings {
  const fromAddress = trimmedEnv("SMTP_FROM") ?? trimmedEnv("SMTP_FROM_EMAIL");
  return {
    host: trimmedEnv("SMTP_HOST"),
    port: Number(process.env.SMTP_PORT),
    user: trimmedEnv("SMTP_USER"),
    password: process.env.SMTP_PASSWORD || process.env.SMTP_PASS,
    from: fromAddress ? composeFromHeader(fromAddress, trimmedEnv("SMTP_FROM_NAME")) : undefined,
  };
}

/** Quotes stay out of the display name so it can never forge mail headers. */
function composeFromHeader(address: string, displayName?: string): string {
  if (!displayName || address.includes("<")) return address;
  const safeName = displayName.replace(/["<>\r\n]/g, "").trim();
  return safeName ? `"${safeName}" <${address}>` : address;
}

function isConfigured(
  settings: AuthEmailSettings,
): settings is ConfiguredAuthEmailSettings {
  return Boolean(
    settings.host &&
    Number.isInteger(settings.port) &&
    settings.port >= 1 &&
    settings.port <= 65535 &&
    settings.user &&
    settings.password &&
    settings.from,
  );
}

export function isAuthEmailConfigured(): boolean {
  return isConfigured(readAuthEmailSettings());
}

/**
 * Mailtrap's Testing sandbox endpoints and a local capture server can only ever
 * show the message to the developer. Mailtrap's `live.` endpoint is deliberately
 * excluded because it relays to real inboxes.
 */
export function isSandboxSmtpHost(host: string): boolean {
  const normalized = host.toLowerCase();
  if (normalized === "localhost" || normalized === "127.0.0.1" || normalized === "[::1]") {
    return true;
  }
  return (
    normalized === "smtp.mailtrap.io" ||
    (normalized.startsWith("sandbox.") && normalized.endsWith(".mailtrap.io"))
  );
}

function getTransporter(): { client: Transporter; from: string } {
  const settings = readAuthEmailSettings();
  if (!isConfigured(settings)) {
    throw new Error("SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM must be configured.");
  }

  // The password is excluded from the cache key so it can never reach a log line;
  // rotating only the password therefore needs a server restart.
  const key = `${settings.host}|${settings.port}|${settings.user}|${settings.from}`;
  if (!cachedTransport || cachedTransport.key !== key) {
    cachedTransport = {
      key,
      transporter: nodemailer.createTransport({
        host: settings.host,
        port: settings.port,
        secure: settings.port === 465,
        requireTLS: settings.port !== 465,
        auth: { user: settings.user, pass: settings.password },
      }),
    };
  }

  if (
    process.env.NODE_ENV !== "production" &&
    !liveRelayWarned &&
    !isSandboxSmtpHost(settings.host)
  ) {
    liveRelayWarned = true;
    console.error(
      `SMTP transport is not a sandbox (${settings.host}:${settings.port}). Development mail can reach real inboxes — use Mailtrap Testing credentials instead.`,
    );
  }

  return { client: cachedTransport.transporter, from: settings.from };
}

export function assertEmailDeliveryConfigured(): void {
  getTransporter();
}

export async function sendAuthEmail({ to, subject, text, html }: AuthEmail): Promise<void> {
  const { client, from } = getTransporter();
  await client.sendMail({ from, to, subject, text, ...(html ? { html } : {}) });
}

/**
 * Delivery for messages that describe an action which already happened (welcome
 * mail, security alerts). A mailer outage must not fail sign-up or a password
 * change, so only the error name is logged — never the recipient or credentials.
 */
export async function trySendAuthEmail(email: AuthEmail): Promise<boolean> {
  try {
    await sendAuthEmail(email);
    return true;
  } catch (error) {
    console.error(
      "Email delivery failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return false;
  }
}
