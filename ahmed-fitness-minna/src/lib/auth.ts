import "server-only";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { rawConfig } from "../../gym.config";
import { getMongoClient, getMongoDb } from "@/lib/mongodb";
import { sendAuthEmail } from "@/lib/auth-email";
import { isEmailVerificationEnabled, isMfaEnforcementEnabled } from "@/lib/auth-config";
import { getPasswordValidationError } from "@/lib/password-policy";
import { assignRole } from "@/server/identity";
import { getAuthBaseURL } from "@/lib/auth-url";
import { assertProductionConfiguration } from "@/lib/production-config";
import { getAuthIpAddressHeaders, parseTrustedProxyCidrs } from "@/lib/proxy-config";

export { getAuthBaseURL } from "@/lib/auth-url";

export function getAuthAppName(): string {
  return process.env.GYM_NAME?.trim() || rawConfig.brand.name;
}

function createAuthInstance() {
  assertProductionConfiguration();
  const baseURL = getAuthBaseURL();
  const secret = process.env.BETTER_AUTH_SECRET;
  const appName = getAuthAppName();
  const emailVerificationEnabled = isEmailVerificationEnabled();
  const mfaEnforcementEnabled = isMfaEnforcementEnabled();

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
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: emailVerificationEnabled,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendAuthEmail({
          to: user.email,
          subject: `Reset your ${appName} password`,
          text: `Use this link to reset your password. If you did not request a reset, you can ignore this email.\n\n${url}`,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: emailVerificationEnabled,
      autoSignInAfterVerification: false,
      sendVerificationEmail: async ({ user, url }) => {
        await sendAuthEmail({
          to: user.email,
          subject: `Verify your ${appName} email`,
          text: `Verify your email address using this link:\n\n${url}`,
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 14,
      updateAge: 60 * 60 * 12,
      freshAge: 60 * 15,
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
        "/request-password-reset": { window: 3600, max: 20 },
        "/send-verification-email": { window: 3600, max: 20 },
        "/two-factor/*": { window: 60, max: 30 },
      },
    },
    plugins: [
      ...(mfaEnforcementEnabled ? [twoFactor({ issuer: appName })] : []),
      nextCookies(),
    ],
    hooks: {
      before: createAuthMiddleware(async (context) => {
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
      }),
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await assignRole(user.id, "Member");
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
