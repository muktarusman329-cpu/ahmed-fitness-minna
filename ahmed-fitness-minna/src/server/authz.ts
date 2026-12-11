import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getAuth, getAuthBaseURL } from "@/lib/auth";
import { isEmailVerificationEnabled, isMfaEnforcementEnabled } from "@/lib/auth-config";
import {
  canAccessMemberWith,
  hasSatisfiedRoleMfa as hasSatisfiedRoleMfaWithPolicy,
  hasPermission,
  hasVerifiedEmail,
  isAccountSuspended,
  type AuthActor,
} from "@/lib/authorization";
import {
  AUTH_PERMISSIONS,
  AUTH_ROLES,
  type AuthPermission,
  type AuthRole,
  getRoleAssignment,
  isTrainerAssignedToMember,
} from "@/server/identity";
import { resolveSecondFactorMethod } from "@/server/two-factor-policy";
import { resolveAccountImage } from "@/server/profile-picture";

export type { AuthActor } from "@/lib/authorization";

const privilegedRoles: AuthRole[] = ["Owner", "Administrator"];

function hasSatisfiedRoleMfa(actor: AuthActor): boolean {
  return hasSatisfiedRoleMfaWithPolicy(actor, isMfaEnforcementEnabled());
}

function requiresVerifiedEmail(): boolean {
  return isEmailVerificationEnabled();
}

function unverifiedEmailResponse(): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      code: "EMAIL_NOT_VERIFIED",
      message: "Verify your email address before using this part of the gym.",
    },
    { status: 403 },
  );
}

export async function getAuthActor(requestHeaders: Headers): Promise<AuthActor | null> {
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;

  const assignment = await getRoleAssignment(session.user.id);
  if (!assignment || !AUTH_ROLES.includes(assignment.role)) return null;
  if (isAccountSuspended(assignment.suspendedAt)) return null;

  const permissions = Array.isArray(assignment.permissions)
    ? assignment.permissions.filter((permission): permission is AuthPermission =>
        AUTH_PERMISSIONS.includes(permission),
      )
    : [];

  const image = await resolveAccountImage({
    role: assignment.role,
    userId: session.user.id,
    sessionImage: "image" in session.user ? session.user.image : null,
  }).catch((error) => {
    console.error(
      "Account avatar could not be resolved:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return null;
  });

  const twoFactorEnabled =
    "twoFactorEnabled" in session.user && session.user.twoFactorEnabled === true;
  // Only the roles with a genuine authenticator requirement need the extra
  // read, so ordinary member traffic stays a single session lookup.
  const twoFactorMethod =
    privilegedRoles.includes(assignment.role) &&
    twoFactorEnabled &&
    isMfaEnforcementEnabled()
      ? await resolveSecondFactorMethod(session.user.id, twoFactorEnabled)
      : undefined;

  return {
    userId: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: assignment.role,
    permissions,
    twoFactorEnabled,
    emailVerified:
      "emailVerified" in session.user ? session.user.emailVerified === true : undefined,
    twoFactorMethod,
    image,
  };
}

export async function canAccessMember(
  actor: AuthActor,
  memberUserId: string,
): Promise<boolean> {
  return canAccessMemberWith(actor, memberUserId, isTrainerAssignedToMember);
}

const resolvePageActor = cache(async (): Promise<AuthActor | null> => {
  return getAuthActor(await headers());
});

/**
 * The viewer of the page being rendered, or `null` when nobody is signed in. Cached for
 * the request, so a layout and the page inside it that both need the session share one
 * read instead of one each. Authorization is unchanged: this only decides what a public
 * screen links to, and every private route still resolves the actor for itself.
 */
export async function getPageViewer(): Promise<AuthActor | null> {
  return resolvePageActor();
}

export async function requirePageActor(): Promise<AuthActor> {
  const actor = await resolvePageActor();
  if (!actor) redirect("/login");
  if (!hasVerifiedEmail(actor, requiresVerifiedEmail())) redirect("/verify-email");
  return actor;
}

export async function requirePageRole(role: AuthRole | AuthRole[]): Promise<AuthActor> {
  const actor = await requirePageActor();
  if (!(Array.isArray(role) ? role : [role]).includes(actor.role)) redirect("/dashboard");
  if (!hasSatisfiedRoleMfa(actor)) {
    redirect("/admin/security");
  }
  return actor;
}

export async function requirePagePermission(permission: AuthPermission): Promise<AuthActor> {
  const actor = await requirePageActor();
  if (!hasSatisfiedRoleMfa(actor)) redirect("/admin/security");
  if (!hasPermission(actor, permission)) redirect("/dashboard");
  return actor;
}

export async function requireApiActor(
  requestHeaders: Headers,
): Promise<{ actor: AuthActor } | { response: NextResponse }> {
  const actor = await getAuthActor(requestHeaders);
  if (!actor) {
    return {
      response: NextResponse.json({ ok: false, message: "Authentication required." }, { status: 401 }),
    };
  }
  if (!hasVerifiedEmail(actor, requiresVerifiedEmail())) return { response: unverifiedEmailResponse() };
  if (!hasSatisfiedRoleMfa(actor)) {
    return {
      response: NextResponse.json(
        { ok: false, message: "Complete multi-factor authentication setup first." },
        { status: 403 },
      ),
    };
  }
  return { actor };
}

export async function requireApiPermission(
  requestHeaders: Headers,
  permission: AuthPermission,
): Promise<{ actor: AuthActor } | { response: NextResponse }> {
  const authorization = await requireApiActor(requestHeaders);
  if ("response" in authorization) return authorization;
  const { actor } = authorization;
  if (!hasPermission(actor, permission)) {
    return {
      response: NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 }),
    };
  }
  return { actor };
}

export function hasTrustedMutationOrigin(requestHeaders: Headers): boolean {
  const origin = requestHeaders.get("origin");
  if (!origin) return false;

  const allowedOrigins = [getAuthBaseURL(), process.env.NEXT_PUBLIC_SITE_URL]
    .filter((value): value is string => Boolean(value))
    .map((value) => {
      try {
        return new URL(value).origin;
      } catch {
        return null;
      }
    })
    .filter((value): value is string => value !== null);

  return allowedOrigins.includes(origin);
}

export async function requireApiRole(
  requestHeaders: Headers,
  role: AuthRole,
): Promise<{ actor: AuthActor } | { response: NextResponse }> {
  const actor = await getAuthActor(requestHeaders);
  if (!actor) {
    return {
      response: NextResponse.json({ ok: false, message: "Authentication required." }, { status: 401 }),
    };
  }
  if (actor.role !== role) {
    return {
      response: NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 }),
    };
  }
  if (!hasVerifiedEmail(actor, requiresVerifiedEmail())) return { response: unverifiedEmailResponse() };
  if (!hasSatisfiedRoleMfa(actor)) {
    return {
      response: NextResponse.json(
        { ok: false, message: "Complete multi-factor authentication setup first." },
        { status: 403 },
      ),
    };
  }
  return { actor };
}

export function isPrivilegedRole(role: AuthRole): boolean {
  return privilegedRoles.includes(role);
}
