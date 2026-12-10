import { loadEnvConfig } from "@next/env";
import {
  isAuthEmailConfigured,
  isSandboxSmtpHost,
  readAuthEmailSettings,
  sendAuthEmail,
} from "../src/lib/auth-email";
import {
  renderNewsletterConfirmationEmail,
  renderPasswordChangedEmail,
  renderPasswordResetEmail,
  renderTwoFactorStatusEmail,
  renderVerificationEmail,
  renderWelcomeEmail,
} from "../src/lib/email-templates";
import { rawConfig } from "../gym.config";

loadEnvConfig(process.cwd());

const DEFAULT_RECIPIENT = "mailtrap-smoke@example.test";
const sampleToken = "8f2c1d4a5b6c7e8f9a0b1c2d3e4f5a6b";

function siteUrl(): string {
  return (
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "http://localhost:3000"
  );
}

async function main(): Promise<void> {
  const recipient = process.argv[2]?.trim() || DEFAULT_RECIPIENT;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    console.error(`"${recipient}" is not a valid email address.`);
    process.exitCode = 1;
    return;
  }

  const settings = readAuthEmailSettings();
  if (!isAuthEmailConfigured()) {
    console.error(
      "SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM (see .env.example).",
    );
    process.exitCode = 1;
    return;
  }

  // The sandbox check is the reason this command is safe to run against a real
  // database: Mailtrap's testing inbox captures everything, and the live
  // endpoints are refused so a mistake here cannot reach a member.
  if (!isSandboxSmtpHost(settings.host ?? "")) {
    console.error(
      `Refusing to send: SMTP_HOST "${settings.host}" is not a Mailtrap Testing sandbox or a local capture server.`,
    );
    process.exitCode = 1;
    return;
  }

  const identity = {
    appName: process.env.GYM_NAME?.trim() || rawConfig.brand.name,
    siteUrl: siteUrl(),
  };
  const messages = [
    renderWelcomeEmail(identity, {
      displayName: "Amina Yusuf",
      signInUrl: `${identity.siteUrl}/login`,
    }),
    renderVerificationEmail(identity, {
      displayName: "Amina Yusuf",
      url: `${identity.siteUrl}/api/auth/verify-email?token=${sampleToken}`,
    }),
    renderPasswordResetEmail(identity, {
      displayName: "Amina Yusuf",
      url: `${identity.siteUrl}/reset-password?token=${sampleToken}`,
    }),
    renderPasswordChangedEmail(identity, {
      displayName: "Amina Yusuf",
      occurredAt: new Date(),
      forgotPasswordUrl: `${identity.siteUrl}/forgot-password`,
    }),
    renderTwoFactorStatusEmail(identity, {
      displayName: "Amina Yusuf",
      enabled: true,
      occurredAt: new Date(),
      securityUrl: `${identity.siteUrl}/account/security`,
    }),
    renderNewsletterConfirmationEmail(identity, {
      email: recipient,
      url: `${identity.siteUrl}/newsletter/confirm?token=${sampleToken}`,
    }),
  ];

  console.info(`Sending ${messages.length} template messages to ${recipient} via ${settings.host}:${settings.port}.`);
  let failed = 0;
  for (const message of messages) {
    try {
      await sendAuthEmail({ to: recipient, ...message });
      console.info(`  accepted  ${message.subject}`);
    } catch (error) {
      failed += 1;
      console.error(`  rejected  ${message.subject} (${error instanceof Error ? error.name : "UnknownError"})`);
    }
  }

  if (failed > 0) {
    console.error(`${failed} of ${messages.length} messages failed. Check the SMTP credentials in .env.local.`);
    process.exitCode = 1;
    return;
  }
  console.info("Open the Mailtrap Testing inbox to review the rendered messages.");
}

main().catch((error: unknown) => {
  console.error(
    "Email smoke test failed:",
    error instanceof Error ? error.name : "UnknownError",
  );
  process.exitCode = 1;
});
