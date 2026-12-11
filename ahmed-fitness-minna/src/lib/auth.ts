import "server-only";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { rawConfig } from "../../gym.config";
import { getMongoClient, getMongoDb } from "@/lib/mongodb";
import {
  isAuthEmailConfigured,
  sendAuthEmail,
  trySendAuthEmail,
} from "@/lib/auth-email";
import {
  renderEmailOtpEmail,
  renderPasswordChangedEmail,
  renderPasswordResetEmail,
  renderStaffInvitationEmail,
  renderTwoFactorStatusEmail,
  renderVerificationEmail,
  renderWelcomeEmail,
} from "@/lib/email-templates";
import { isProvisionedAccountContext, isProvisionedAccountRequest } from "@/lib/account-source";
import { isServerProvisionedSignUp } from "@/lib/provisioning-scope";
import {
  EMAIL_OTP_DIGITS,
  EMAIL_OTP_LIFETIME_MINUTES,
  EMAIL_OTP_MAX_ATTEMPTS,
  EMAIL_VERIFICATION_TTL_SECONDS,
  getGoogleOAuthConfig,
  isEmailVerificationEnabled,
  isMfaEnforcementEnabled,
} from "@/lib/auth-config";
import { getPasswordValidationError } from "@/lib/password-policy";
import { assignRole, getRoleAssignment, getUserContact } from "@/server/identity";
import { claimEmailVerificationLink } from "@/server/email-verification-links";
import {
  completeStaffInvitation,
  describeStaffRole,
  getPendingStaffInvitation,
  markStaffInvitationDelivery,
  type StaffInvitationSummary,
} from "@/server/staff-invitations";
import { canUseEmailOtp, hashEmailOtp } from "@/server/two-factor-policy";
import { getAuthBaseURL } from "@/lib/auth-url";
import { assertProductionConfiguration } from "@/lib/production-config";
import { getAuthIpAddressHeaders, parseTrustedProxyCidrs } from "@/lib/proxy-config";

export { getAuthBaseURL } from "@/lib/auth-url";

export function getAuthAppName(): string {
  return process.env.GYM_NAME?.trim() || rawConfig.brand.name;
}

/**
 * A missing invitation must never cost someone their only usable link. When the
 * record cannot be read, both mail hooks fall back to the generic message the
 * same token already supports, so the workflow degrades to the old behaviour
 * rather than to silence.
 */
async function findPendingInvitation(
  userId: string,
): Promise<StaffInvitationSummary | null> {
  try {
    return await getPendingStaffInvitation(userId);
  } catch (error) {
    console.error(
      "Staff invitation state could not be read:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return null;
  }
}

function createAuthInstance() {
  assertProductionConfiguration();
  const baseURL = getAuthBaseURL();
  const secret = process.env.BETTER_AUTH_SECRET;
  const appName = getAuthAppName();
  const emailVerificationEnabled = isEmailVerificationEnabled();
  const mfaEnforcementEnabled = isMfaEnforcementEnabled();
  const googleOAuth = getGoogleOAuthConfig();
  const emailIdentity = { appName, siteUrl: baseURL };
  // Email codes need a working mailer before they can be offered at sign-in.
  const emailOtpEnabled = mfaEnforcementEnabled && isAuthEmailConfigured();

  async function sendPasswordChangedEmail(userId: string): Promise<void> {
    const contact = await getUserContact(userId);
    if (!contact) return;
    await trySendAuthEmail({
      to: contact.email,
      ...renderPasswordChangedEmail(emailIdentity, {
        displayName: contact.name,
        occurredAt: new Date(),
        forgotPasswordUrl: `${baseURL}/forgot-password`,
      }),
    });
  }

  /**
   * A token-backed reset writes the credential account through the adapter's
   * bulk update, so `databaseHooks.account.update.after` receives that result
   * rather than an account with a user id. The library's own reset callback is
   * the reliable notice that activation finished, and it also restores the
   * security mail a forgotten-password reset is supposed to send.
   */
  async function completeResetThenNotify(userId: string): Promise<void> {
    let activated = false;
    try {
      activated = (await completeStaffInvitation(userId)) !== null;
    } catch (error) {
      console.error(
        "Staff invitation could not be marked as accepted:",
        error instanceof Error ? error.name : "UnknownError",
      );
    }
    // Announcing the activation as a password change would alarm someone
    // who has not finished signing up yet.
    if (activated) return;
    await sendPasswordChangedEmail(userId);
  }

  const transactionsEnabled = process.env.MONGODB_TRANSACTIONS_ENABLED === "true";
  // Trusted proxy values are always explicit. Without a declared proxy chain,
  // Better Auth must not trust client-supplied forwarding headers at all.
  const trustedProxyCidrs = parseTrustedProxyCidrs();
  const ipAddress =
    trustedProxyCidrs.length > 0
      ? {
          trustedProxies: trustedProxyCidrs,
          ipAddressHeaders: getAuthIpAddressHeaders(),
        }
      : { disableIpTracking: true };
  return betterAuth({
    appName,
    baseURL,
    ...(secret ? { secret } : {}),
    trustedOrigins: [baseURL],
    database: mongodbAdapter(
      getMongoDb(),
      transactionsEnabled ? { client: getMongoClient() } : undefined,
    ),
    // Google is optional infrastructure: it is only registered when both
    // credentials are present, so a half-configured environment keeps working
    // with email and password instead of advertising a broken provider.
    ...(googleOAuth
      ? {
          socialProviders: {
            google: {
              clientId: googleOAuth.clientId,
              clientSecret: googleOAuth.clientSecret,
            },
          },
        }
      : {}),
    // Account linking stays conservative: Google is deliberately not a trusted
    // provider, so an implicit link requires Google's own verified email AND an
    // already-verified local account with the same address. Linking never
    // rewrites the local profile or rebinds email/emailVerified.
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        disableImplicitLinking: false,
        trustedProviders: [],
        allowDifferentEmails: false,
        allowUnlinkingAll: false,
        updateUserInfoOnLink: false,
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: emailVerificationEnabled,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      onPasswordReset: async ({ user }) => {
        await completeResetThenNotify(user.id);
      },
      sendResetPassword: async ({ user, url, token }) => {
        // An Owner-issued invitation and a forgotten-password request both use
        // the library's reset token. The pending invitation record decides
        // which message the recipient sees, so no client value can pick one.
        const invitation = await findPendingInvitation(user.id);
        if (invitation) {
          try {
            await sendAuthEmail({
              to: user.email,
              ...renderStaffInvitationEmail(emailIdentity, {
                displayName: user.name,
                email: user.email,
                ...describeStaffRole(invitation.role),
                url: `${baseURL}/activate?token=${encodeURIComponent(token)}`,
                expiresAt: new Date(invitation.expiresAt),
              }),
            });
          } catch (error) {
            await markStaffInvitationDelivery(
              user.id,
              "failed",
              error instanceof Error ? error.name : "UnknownError",
            ).catch(() => undefined);
            throw error;
          }
          await markStaffInvitationDelivery(user.id, "sent").catch(() => undefined);
          return;
        }
        await sendAuthEmail({
          to: user.email,
          ...renderPasswordResetEmail(emailIdentity, { displayName: user.name, url }),
        });
      },
    },
    emailVerification: {
      sendOnSignUp: emailVerificationEnabled,
      autoSignInAfterVerification: false,
      expiresIn: EMAIL_VERIFICATION_TTL_SECONDS,
      sendVerificationEmail: async ({ user, token }, request) => {
        // Owner-provisioned staff receive one message, not two: the activation
        // link verifies the address the Owner supplied once the invitee sets a
        // password. A request that is not provably server-provisioned, or whose
        // invitation record is missing, still gets this verification mail.
        if (isProvisionedAccountRequest(request) && (await findPendingInvitation(user.id))) {
          return;
        }
        // The link points at the app page rather than the API endpoint so the
        // page can present verified, expired, invalid and already-used outcomes
        // as its own screens instead of a raw endpoint response.
        const url = `${baseURL}/verify-email?token=${encodeURIComponent(token)}`;
        await sendAuthEmail({
          to: user.email,
          ...renderVerificationEmail(emailIdentity, { displayName: user.name, url }),
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 14,
      updateAge: 60 * 60 * 12,
      freshAge: 60 * 15,
    },
    // `student` records the account type chosen once, at registration, and is the only input the
    // student price is derived from. `required: false` with no default is deliberate: an account
    // created before this field existed, a social sign-up or a staff-provisioned login leaves it
    // absent, and an absent answer cannot buy a discount. `input: true` is only what lets the
    // sign-up form carry it — Better Auth accepts any input field on `/update-user` too, so the
    // self-service write is refused in the before-hook below. An admin correction, when the gym
    // wants one, belongs on an audited server-side path rather than back on this one.
    user: {
      additionalFields: {
        student: {
          type: "boolean",
          required: false,
          input: true,
        },
      },
    },
    // Password-reset and email-verification identifiers are stored as SHA-256
    // hashes, so a database read does not expose usable links. Better Auth
    // applies the same transform on lookup, so no workflow changes are needed.
    verification: {
      storeIdentifier: "hashed",
    },
    advanced: {
      ipAddress,
    },
    // Better Auth's own rules are a coarse backstop. The route-level wrapper in
    // app/api/auth/[...all] applies account-based progressive backoff and
    // per-visitor limits without the library's shared "no trusted IP" bucket.
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 30 },
        "/sign-up/email": { window: 60, max: 30 },
        "/sign-in/social": { window: 60, max: 20 },
        "/request-password-reset": { window: 3600, max: 20 },
        "/send-verification-email": { window: 3600, max: 20 },
        "/two-factor/*": { window: 60, max: 30 },
      },
    },
    plugins: [
      // The plugin is the enrolment capability, so it is always mounted.
      // `AUTH_MFA_ENFORCEMENT_ENABLED` only decides whether a second factor is
      // mandatory. Mounting the plugin conditionally removed `/two-factor/*` from
      // every non-production environment, and the screens that call it reported
      // the resulting 404 as a rejected password.
      twoFactor({
        issuer: appName,
        // Email codes only exist while the mailer works: the plugin
        // advertises the option at sign-in purely because `sendOTP` is
        // configured, and a code nobody can receive is a dead end.
        ...(emailOtpEnabled
          ? {
              otpOptions: {
                period: EMAIL_OTP_LIFETIME_MINUTES,
                digits: EMAIL_OTP_DIGITS,
                allowedAttempts: EMAIL_OTP_MAX_ATTEMPTS,
                storeOTP: { hash: hashEmailOtp },
                sendOTP: async ({ user, otp }) => {
                  if (user.emailVerified === false) {
                    throw new Error(
                      "A sign-in code can only go to a verified email address.",
                    );
                  }
                  const assignment = await getRoleAssignment(user.id);
                  if (!canUseEmailOtp(assignment?.role)) {
                    throw new Error("This account must use an authenticator app.");
                  }
                  await sendAuthEmail({
                    to: user.email,
                    ...renderEmailOtpEmail(emailIdentity, {
                      displayName: user.name,
                      otp,
                      lifetimeMinutes: EMAIL_OTP_LIFETIME_MINUTES,
                    }),
                  });
                },
              },
            }
          : {}),
      }),
      nextCookies(),
    ],
    hooks: {
      before: createAuthMiddleware(async (context) => {
        // The account type is decided at registration and is worth money. `input: true` is what lets
        // the sign-up form carry it, and Better Auth exposes every input field on `/update-user` as
        // well, so without this guard a member could turn a ten percent joining discount into a
        // twenty percent student one whenever they liked.
        if (context.path === "/update-user" && "student" in context.body) {
          throw new APIError("BAD_REQUEST", {
            message: "The account type cannot be changed after registration.",
          });
        }
        const password =
          context.path === "/sign-up/email"
            ? context.body.password
            : context.path === "/reset-password"
              ? context.body.newPassword
              : undefined;
        if (typeof password === "string" && getPasswordValidationError(password)) {
          throw new APIError("BAD_REQUEST", {
            message: "Password does not meet the account security requirements.",
          });
        }

        // Better Auth verification links are stateless JWTs, so presenting the
        // same link twice would look like two successes. Claiming it here, once,
        // makes the link single-use without changing how the token is signed.
        if (context.path === "/verify-email") {
          const token = (context.query as { token?: unknown } | undefined)?.token;
          if (typeof token === "string" && token.length > 0) {
            const claimed = await claimEmailVerificationLink(token).then(
              () => true,
              (error: unknown) => {
                console.error(
                  "Email verification link store unavailable:",
                  error instanceof Error ? error.name : "UnknownError",
                );
                return false;
              },
            );
            if (!claimed) {
              throw new APIError("UNAUTHORIZED", {
                code: "TOKEN_ALREADY_USED",
                message: "This verification link has already been used.",
              });
            }
          }
        }
      }),
      after: createAuthMiddleware(async (context) => {
        // Sign-up answers with a session for the account it just made. When the
        // server made that account on an Owner's behalf, the response belongs to
        // the Owner, and `nextCookies` mirrors every response cookie onto it —
        // which would swap the Owner's session for the invitee's. Hooks registered
        // in the config run ahead of plugin hooks, so clearing the header here
        // leaves the bridge with nothing to copy.
        if (context.path !== "/sign-up/email" || !isServerProvisionedSignUp()) return;
        context.context.responseHeaders?.delete("set-cookie");
      }),
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user, context) => {
            await assignRole(user.id, "Member");
            // Provisioned accounts already receive the set-password invitation
            // that activates them, so a second message would be noise.
            if (isProvisionedAccountContext(context)) return;
            await trySendAuthEmail({
              to: user.email,
              ...renderWelcomeEmail(emailIdentity, {
                displayName: user.name,
                signInUrl: `${baseURL}/login`,
              }),
            });
          },
        },
        update: {
          // The TOTP plugin flips `twoFactorEnabled` without telling anybody. A
          // silent removal of the second factor is exactly what an attacker who
          // already has the password wants, so the change is always mailed.
          after: async (user, context) => {
            const path = context?.path ?? "";
            if (
              path !== "/two-factor/enable" &&
              path !== "/two-factor/disable" &&
              path !== "/two-factor/verify-totp"
            ) {
              return;
            }
            const assignment = await getRoleAssignment(user.id);
            const securityPath =
              assignment && assignment.role !== "Member" ? "/admin/security" : "/account/security";
            // An authenticator is only proven on `/two-factor/verify-totp`, while
            // `/two-factor/enable` for email codes takes effect immediately.
            const enabled = path !== "/two-factor/disable";
            await trySendAuthEmail({
              to: user.email,
              ...renderTwoFactorStatusEmail(emailIdentity, {
                displayName: user.name,
                enabled,
                ...(enabled
                  ? {
                      method:
                        path === "/two-factor/verify-totp" ? "authenticator" : "email",
                    }
                  : {}),
                occurredAt: new Date(),
                securityUrl: `${baseURL}${securityPath}`,
              }),
            });
          },
        },
      },
      account: {
        update: {
          after: async (account, context) => {
            // Only a signed-in change from the profile page reaches this hook with
            // an account document; a reset from a link is handled by
            // `onPasswordReset` above.
            if ((context?.path ?? "") !== "/change-password") return;
            if (account.providerId !== "credential") return;
            await sendPasswordChangedEmail(account.userId);
          },
        },
      },
      session: {
        create: {
          // OAuth sign-in never runs the TOTP challenge that email sign-in
          // performs. When MFA enforcement is on, an owner or administrator
          // must not receive a session from the Google callback; those roles
          // keep signing in with email, password, and their authenticator.
          before: async (session, context) => {
            if (!mfaEnforcementEnabled) return;
            if (!context?.path?.startsWith("/callback/")) return;
            const assignment = await getRoleAssignment(session.userId);
            if (assignment?.role === "Owner" || assignment?.role === "Administrator") {
              return false;
            }
          },
        },
      },
    },
  });
}

type AuthInstance = ReturnType<typeof createAuthInstance>;
let authInstance: AuthInstance | undefined;

export function getAuth(): AuthInstance {
  if (!authInstance) authInstance = createAuthInstance();
  return authInstance;
}
