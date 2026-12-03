import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

type AuthEmail = {
  to: string;
  subject: string;
  text: string;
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

let transporter: Transporter | undefined;

function readAuthEmailSettings(): AuthEmailSettings {
  return {
    host: process.env.SMTP_HOST?.trim(),
    port: Number(process.env.SMTP_PORT),
    user: process.env.SMTP_USER?.trim(),
    password: process.env.SMTP_PASSWORD,
    from: process.env.SMTP_FROM?.trim(),
  };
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

function getTransporter(): { client: Transporter; from: string } {
  const settings = readAuthEmailSettings();
  if (!isConfigured(settings)) {
    throw new Error("SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM must be configured.");
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.port === 465,
      requireTLS: settings.port !== 465,
      auth: { user: settings.user, pass: settings.password },
    });
  }

  return { client: transporter, from: settings.from };
}

export function assertEmailDeliveryConfigured(): void {
  getTransporter();
}

export async function sendAuthEmail({ to, subject, text }: AuthEmail): Promise<void> {
  const { client, from } = getTransporter();
  await client.sendMail({ from, to, subject, text });
}
