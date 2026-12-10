import "server-only";
import { rawConfig } from "../../gym.config";

/**
 * Lamar Fitness email templates.
 *
 * Everything here is server-only and returns plain data (`{ subject, text, html }`).
 * Layout is table-based with inline styles because mail clients strip external
 * stylesheets, web fonts and most modern CSS layout. Only the four approved brand
 * colours are used so a message reads as the product without new palette tokens.
 */

const INK = "#0A0A0A";
const ACCENT = "#E02020";
const PAPER = "#FFFFFF";
const MIST = "#F3F3F3";
// The design system's accessible accent for text and links on light surfaces.
const ACCENT_TEXT = "#B31515";
// Mail clients cannot reliably load the site's webfonts, so email uses the
// recipient's own UI font stack instead of a new brand font. The family names
// stay single-quoted because this string is embedded in double-quoted style
// attributes, where a `"` would end the attribute and drop the rest of the CSS.
const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
};

export type EmailIdentity = {
  appName: string;
  siteUrl: string;
};

type EmailAction = { label: string; url: string };
type EmailDetail = { label: string; value: string };

type EmailBody = {
  preheader: string;
  heading: string;
  intro: string;
  code?: string;
  codeLabel?: string;
  action?: EmailAction;
  bullets?: string[];
  details?: EmailDetail[];
  note?: string;
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Only absolute http(s) URLs may become links or buttons. */
function resolveHttpUrl(value: string | undefined): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function formatEmailClock(value: Date): string {
  return value.toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}

function firstName(displayName: string): string {
  const trimmed = displayName.trim();
  const first = trimmed.split(/\s+/)[0] ?? "";
  return first || "there";
}

function renderHtml(identity: EmailIdentity, body: EmailBody): string {
  const appName = escapeHtml(identity.appName);
  const actionUrl = body.action ? resolveHttpUrl(body.action.url) : "";
  const siteUrl = resolveHttpUrl(identity.siteUrl);
  const year = new Date().getFullYear();
  const paragraphs = [
    `<p style="margin:0 0 16px;font-family:${FONT_STACK};font-size:16px;line-height:1.65;color:${INK};">${escapeHtml(body.intro)}</p>`,
  ];

  if (body.code) {
    paragraphs.push(
      `<table role="presentation" class="email-code-block" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 20px;border-collapse:collapse;"><tr><td align="center" style="padding:22px 16px;background:${MIST};border-radius:12px;"><div class="email-code" style="font-family:${FONT_STACK};font-size:34px;line-height:1.2;font-weight:700;letter-spacing:10px;color:${INK};">${escapeHtml(body.code)}</div>${
        body.codeLabel
          ? `<div style="font-family:${FONT_STACK};font-size:12px;letter-spacing:1.4px;text-transform:uppercase;color:${ACCENT_TEXT};margin-top:10px;">${escapeHtml(body.codeLabel)}</div>`
          : ""
      }</td></tr></table>`,
    );
  }

  if (body.bullets && body.bullets.length > 0) {
    paragraphs.push(
      `<ul style="margin:0 0 20px;padding:0 0 0 20px;font-family:${FONT_STACK};font-size:15px;line-height:1.7;color:${INK};">${body.bullets
        .map((bullet) => `<li style="margin:0 0 8px;">${escapeHtml(bullet)}</li>`)
        .join("")}</ul>`,
    );
  }

  if (body.details && body.details.length > 0) {
    paragraphs.push(
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 20px;border-collapse:collapse;">${body.details
        .map(
          (detail) =>
            `<tr><td style="padding:8px 0;border-bottom:1px solid ${MIST};font-family:${FONT_STACK};font-size:13px;letter-spacing:0.6px;text-transform:uppercase;color:${ACCENT_TEXT};">${escapeHtml(detail.label)}</td><td style="padding:8px 0;border-bottom:1px solid ${MIST};font-family:${FONT_STACK};font-size:15px;color:${INK};text-align:right;">${escapeHtml(detail.value)}</td></tr>`,
        )
        .join("")}</table>`,
    );
  }

  if (actionUrl) {
    paragraphs.push(
      `<table role="presentation" class="email-action" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border-collapse:separate;"><tr><td align="center" bgcolor="${ACCENT}" style="border-radius:999px;"><a class="email-button" href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:14px 28px;font-family:${FONT_STACK};font-size:15px;font-weight:700;letter-spacing:0.4px;color:${INK};text-decoration:none;border-radius:999px;">${escapeHtml(body.action!.label)}</a></td></tr></table>`,
    );
    paragraphs.push(
      `<p style="margin:0 0 20px;font-family:${FONT_STACK};font-size:13px;line-height:1.6;color:${INK};">If the button does not work, paste this link into your browser:<br /><a href="${escapeHtml(actionUrl)}" style="color:${ACCENT_TEXT};word-break:break-all;">${escapeHtml(actionUrl)}</a></p>`,
    );
  }

  if (body.note) {
    paragraphs.push(
      `<p style="margin:0;font-family:${FONT_STACK};font-size:13px;line-height:1.6;color:${INK};">${escapeHtml(body.note)}</p>`,
    );
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light" />
<meta name="supported-color-schemes" content="light" />
<meta name="x-apple-disable-message-reformatting" />
<title>${appName}</title>
<style>
body{margin:0;padding:0;width:100%!important;background:${MIST};}
a{color:${ACCENT_TEXT};}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;}
.email-shell{width:600px;max-width:600px;}
.email-pad{padding:32px;}
.email-button{display:inline-block!important;}
@media only screen and (max-width:620px){
.email-shell{width:100%!important;}
.email-pad{padding:24px 20px!important;}
.email-button{display:block!important;width:100%!important;box-sizing:border-box;}
.email-action{width:100%!important;}
.email-code{font-size:28px!important;letter-spacing:7px!important;}
.email-wordmark{font-size:20px!important;letter-spacing:2px!important;}
.email-footer{padding:24px 20px!important;}
}
</style>
</head>
<body style="margin:0;padding:0;background:${MIST};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(body.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${MIST};width:100%!important;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" class="email-shell" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAPER}" style="width:600px;max-width:600px;background:${PAPER};border-radius:16px;overflow:hidden;">
<tr><td style="padding:26px 32px;background:${INK};">
<span class="email-wordmark" style="font-family:${FONT_STACK};font-size:22px;font-weight:700;letter-spacing:3px;color:${PAPER};">${appName}</span>
<div style="font-family:${FONT_STACK};font-size:11px;letter-spacing:2px;color:${ACCENT};margin-top:6px;">${escapeHtml(rawConfig.brand.tagline.toUpperCase())}</div>
</td></tr>
<tr><td class="email-pad" style="padding:32px;background:${PAPER};">
<h1 style="margin:0 0 14px;font-family:${FONT_STACK};font-size:24px;line-height:1.3;font-weight:700;color:${INK};">${escapeHtml(body.heading)}</h1>
${paragraphs.join("\n")}
</td></tr>
<tr><td class="email-footer" style="padding:24px 32px;background:${INK};">
<p style="margin:0 0 8px;font-family:${FONT_STACK};font-size:12px;line-height:1.6;color:${MIST};">You are receiving this message because you have an account or an active request with ${appName}.</p>
<p style="margin:0;font-family:${FONT_STACK};font-size:12px;line-height:1.6;color:${MIST};">${siteUrl ? `<a href="${escapeHtml(siteUrl)}" style="color:${MIST};text-decoration:underline;">${appName}</a> · ` : ""}&copy; ${year}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

function renderText(identity: EmailIdentity, body: EmailBody): string {
  const actionUrl = body.action ? resolveHttpUrl(body.action.url) : "";
  const lines = [
    identity.appName.toUpperCase(),
    "",
    body.heading,
    "",
    body.intro,
    "",
  ];

  if (body.code) {
    lines.push(body.codeLabel ? `${body.codeLabel}: ${body.code}` : body.code, "");
  }

  if (body.bullets && body.bullets.length > 0) {
    for (const bullet of body.bullets) lines.push(`- ${bullet}`);
    lines.push("");
  }

  if (body.details && body.details.length > 0) {
    for (const detail of body.details) lines.push(`${detail.label}: ${detail.value}`);
    lines.push("");
  }

  if (body.action && actionUrl) {
    lines.push(`${body.action.label}: ${actionUrl}`, "");
  }

  if (body.note) lines.push(body.note, "");

  if (identity.siteUrl) lines.push(`${identity.appName} — ${identity.siteUrl}`);

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function renderEmail(identity: EmailIdentity, body: EmailBody, subject: string): RenderedEmail {
  return { subject, text: renderText(identity, body), html: renderHtml(identity, body) };
}

export function renderWelcomeEmail(
  identity: EmailIdentity,
  input: { displayName: string; signInUrl: string },
): RenderedEmail {
  return renderEmail(
    identity,
    {
      preheader: "Your account is ready.",
      heading: `Welcome, ${firstName(input.displayName)}`,
      intro:
        "Your account is active. Sign in to see your training programmes, class schedule, membership status and progress records.",
      action: { label: "Sign in to your account", url: input.signInUrl },
      bullets: [
        "Track attendance with your personal QR pass.",
        "Book training sessions with your coach.",
        "Manage your membership and security settings from one dashboard.",
      ],
      note: "If you did not create this account, tell the front desk so we can secure it.",
    },
    `Welcome to ${identity.appName}`,
  );
}

export function renderVerificationEmail(
  identity: EmailIdentity,
  input: { displayName: string; url: string },
): RenderedEmail {
  return renderEmail(
    identity,
    {
      preheader: "Confirm your email address to finish setting up your account.",
      heading: "Verify your email address",
      intro: `Hello ${firstName(input.displayName)}, confirm that this address belongs to you before you start training with us.`,
      action: { label: "Verify email address", url: input.url },
      note: "The link works once and expires 24 hours after it is sent. If you did not request an account, you can ignore this message.",
    },
    `Verify your ${identity.appName} email`,
  );
}

/**
 * The one-time sign-in code is the credential itself, so it appears in the body
 * only — never in the subject line or preheader, which mail clients surface in
 * lock-screen and inbox-list previews.
 */
export function renderEmailOtpEmail(
  identity: EmailIdentity,
  input: { displayName: string; otp: string; lifetimeMinutes: number },
): RenderedEmail {
  return renderEmail(
    identity,
    {
      preheader: `Use it within ${input.lifetimeMinutes} minutes. It works once.`,
      heading: `Hello ${firstName(input.displayName)}`,
      intro: `Enter this code to finish signing in to ${identity.appName}. It works once and expires in ${input.lifetimeMinutes} minutes.`,
      code: input.otp,
      codeLabel: "Sign-in code",
      bullets: [
        `${identity.appName} staff will never ask you for this code.`,
        "Never share it by phone, message or email.",
      ],
      note: "If you did not try to sign in, someone else knows your password. Change it immediately and tell the front desk.",
    },
    `Your ${identity.appName} sign-in code`,
  );
}

export function renderPasswordResetEmail(
  identity: EmailIdentity,
  input: { displayName: string; url: string },
): RenderedEmail {
  return renderEmail(
    identity,
    {
      preheader: "Choose a new password so you can sign in again.",
      heading: "Reset your password",
      intro: `Hello ${firstName(input.displayName)}, use the button below to choose a password and sign in again. Nothing changes until you do.`,
      action: { label: "Choose a new password", url: input.url },
      note: "For your security this link can be used once and expires shortly after it is sent. If you did not request a reset, ignore this email and change your password from the account security page.",
    },
    `Reset your ${identity.appName} password`,
  );
}

/**
 * Staff activation replaces the two-message flow (set-password mail plus a
 * separate verification mail) with one instruction: choose a password. Setting
 * it from this link is what verifies the address, so the message has to state
 * the expiry and the recovery path clearly.
 */
export function renderStaffInvitationEmail(
  identity: EmailIdentity,
  input: {
    displayName: string;
    email: string;
    roleLabel: string;
    workspaceLabel: string;
    url: string;
    expiresAt: Date;
  },
): RenderedEmail {
  return renderEmail(
    identity,
    {
      preheader: `Your ${input.roleLabel.toLowerCase()} account is waiting for you to choose a password.`,
      heading: `Your ${identity.appName} ${input.roleLabel} account`,
      intro: `Hello ${firstName(input.displayName)}, your ${input.roleLabel} account has been created at ${identity.appName}. Choose your own password to activate it — nobody else knows or can see it.`,
      action: { label: "Activate my account", url: input.url },
      details: [
        { label: "Account role", value: input.roleLabel },
        { label: "Sign-in email", value: input.email },
        { label: "Activation expires", value: formatEmailClock(input.expiresAt) },
      ],
      bullets: [
        "Pick a password of at least 12 characters that you do not use anywhere else.",
        `Sign in with this email address and your new password at ${identity.siteUrl.replace(/^https?:\/\//, "")}.`,
        `You will go straight to the ${input.workspaceLabel}.`,
      ],
      note: "The activation link works once and expires at the time shown above. If it lapses, ask the owner of this gym to resend the invitation, or choose “Forgot password?” on the sign-in page. Never forward this link — it is your account.",
    },
    `Activate your ${identity.appName} ${input.roleLabel} account`,
  );
}

export function renderPasswordChangedEmail(
  identity: EmailIdentity,
  input: { displayName: string; occurredAt: Date; forgotPasswordUrl: string },
): RenderedEmail {
  return renderEmail(
    identity,
    {
      preheader: "Security alert: your account password was changed.",
      heading: "Your password was changed",
      intro: `Hello ${firstName(input.displayName)}, the password for your ${identity.appName} account was just replaced.`,
      details: [{ label: "When", value: formatEmailClock(input.occurredAt) }],
      action: { label: "Reset your password again", url: input.forgotPasswordUrl },
      note: "If this was not you, reset your password immediately and tell the front desk so we can review your account activity.",
    },
    `Your ${identity.appName} password was changed`,
  );
}

export function renderTwoFactorStatusEmail(
  identity: EmailIdentity,
  input: {
    displayName: string;
    enabled: boolean;
    occurredAt: Date;
    securityUrl: string;
    method?: "authenticator" | "email";
  },
): RenderedEmail {
  const factor = input.method === "email" ? "an email code" : "an authenticator app";
  const heading = input.enabled
    ? "Two-factor authentication is on"
    : "Two-factor authentication is off";
  return renderEmail(
    identity,
    {
      preheader: input.enabled
        ? `Sign-ins now need ${factor}.`
        : "Your account no longer requires a second factor.",
      heading,
      intro: input.enabled
        ? `Hello ${firstName(input.displayName)}, your account now needs a code from ${factor} every time you sign in. Keep your recovery codes somewhere safe.`
        : `Hello ${firstName(input.displayName)}, two-factor authentication was just removed from your account, so your password alone now protects it.`,
      details: [{ label: "When", value: formatEmailClock(input.occurredAt) }],
      action: {
        label: input.enabled ? "Review security settings" : "Turn two-factor back on",
        url: input.securityUrl,
      },
      note: "If you did not make this change, sign in and review your security settings right away.",
    },
    `Two-factor authentication ${input.enabled ? "enabled" : "disabled"} on your ${identity.appName} account`,
  );
}

export function renderNewsletterConfirmationEmail(
  identity: EmailIdentity,
  input: { email: string; url: string },
): RenderedEmail {
  return renderEmail(
    identity,
    {
      preheader: "One click left before the newsletter starts.",
      heading: "Confirm your newsletter subscription",
      intro: `We need to confirm that ${input.email} is yours before we send programme news, class updates and offers.`,
      action: { label: "Confirm subscription", url: input.url },
      note: "The link expires in 48 hours and can only be used once. If you did not request this, you can ignore this email and stay unsubscribed.",
    },
    "Confirm your newsletter subscription",
  );
}
