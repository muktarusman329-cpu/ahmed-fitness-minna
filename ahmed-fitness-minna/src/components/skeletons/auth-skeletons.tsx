import type { ReactNode } from "react";
import {
  SkeletonRegion,
  SkBlock,
  SkCircle,
  SkLine,
  SkRow,
  SkStack,
} from "@/components/skeletons/primitives";

function AuthCardSkeleton({
  name,
  label,
  children,
}: {
  name: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <SkeletonRegion name={name} label={label}>
      <section className="auth-card">
        <div className="auth-card__brand">
          <SkBlock className="sk-block" style={{ width: 142, height: 34 }} />
        </div>
        <SkLine className="sk-line--sm" style={{ width: 138 }} />
        <SkLine className="sk-line--xl sk-mt-12" style={{ width: "min(320px, 88%)" }} />
        <SkLine className="sk-mt-10" style={{ width: "94%" }} />
        <div className="auth-card__body sk-stack">
          {children}
        </div>
      </section>
    </SkeletonRegion>
  );
}

export function AuthScreenSkeleton({
  name,
  label,
  children,
}: {
  name: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <main className="auth-screen" data-shell="auth" aria-busy="true">
      <div className="auth-screen__media" aria-hidden="true">
        <SkBlock className="sk-fill sk-auth-media" />
      </div>
      <div className="auth-screen__veil" aria-hidden="true" />
      <header className="auth-screen__bar" aria-hidden="true">
        <SkBlock className="sk-block" style={{ width: 150, height: 34 }} />
        <SkLine className="sk-line--sm" style={{ width: 132 }} />
      </header>
      <div className="auth-screen__stage">
        <div className="auth-screen__content">
          <AuthCardSkeleton name={name} label={label}>
            {children}
          </AuthCardSkeleton>
        </div>
      </div>
    </main>
  );
}

function AuthSubmit({ width = "100%" }: { width?: string | number }) {
  return <SkBlock className="sk-button" style={{ width, height: 52 }} />;
}

function AuthSwitchSkeleton() {
  return <SkLine className="sk-line--sm" style={{ width: 208 }} />;
}

export function LoginSkeleton() {
  return (
    <AuthCardSkeleton name="auth-login" label="Loading sign in">
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 82 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 96 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <SkRow justify="between">
        <SkLine className="sk-line--sm" style={{ width: 104 }} />
        <SkLine className="sk-line--sm" style={{ width: 112 }} />
      </SkRow>
      <AuthSubmit />
      <AuthSwitchSkeleton />
    </AuthCardSkeleton>
  );
}

export function RegisterSkeleton() {
  return (
    <AuthCardSkeleton name="auth-register" label="Loading member registration">
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 76 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 86 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 92 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
        <SkLine className="sk-line--sm" style={{ width: "72%" }} />
      </SkStack>
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 110 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <SkRow>
        <SkCircle size={18} />
        <SkLine className="sk-line--sm" style={{ width: "76%" }} />
      </SkRow>
      <AuthSubmit />
      <AuthSwitchSkeleton />
    </AuthCardSkeleton>
  );
}

export function ForgotPasswordSkeleton() {
  return (
    <AuthCardSkeleton name="auth-forgot-password" label="Loading password reset request">
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 86 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <AuthSubmit />
      <AuthSwitchSkeleton />
    </AuthCardSkeleton>
  );
}

export function ResetPasswordSkeleton() {
  return (
    <AuthCardSkeleton name="auth-reset-password" label="Loading password reset">
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 100 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
        <SkLine className="sk-line--sm" style={{ width: "84%" }} />
        <SkLine className="sk-line--sm" style={{ width: "66%" }} />
      </SkStack>
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 118 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <AuthSubmit />
      <AuthSwitchSkeleton />
    </AuthCardSkeleton>
  );
}

export function ActivateAccountSkeleton() {
  return (
    <AuthCardSkeleton name="auth-activate" label="Loading account activation">
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 126 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
        <SkLine className="sk-line--sm" style={{ width: "78%" }} />
        <SkLine className="sk-line--sm" style={{ width: "58%" }} />
      </SkStack>
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 110 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <AuthSubmit />
      <AuthSwitchSkeleton />
    </AuthCardSkeleton>
  );
}

export function VerifyEmailSkeleton() {
  return (
    <AuthCardSkeleton name="auth-verify-email" label="Loading email verification">
      <SkLine style={{ width: "92%" }} />
      <SkLine className="sk-line--sm" style={{ width: "74%" }} />
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 86 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <AuthSubmit />
      <AuthSwitchSkeleton />
    </AuthCardSkeleton>
  );
}

export function AdminSecuritySkeleton() {
  return (
    <AuthScreenSkeleton name="admin-security" label="Loading security setup">
      <div style={{ display: "flex", justifyContent: "center" }}>
        <SkBlock className="sk-block" style={{ width: 172, height: 172 }} />
      </div>
      <SkLine style={{ width: "96%" }} />
      <SkLine className="sk-line--sm" style={{ width: "82%" }} />
      <SkStack gap={9}>
        <SkLine className="sk-line--sm" style={{ width: 122 }} />
        <SkBlock className="sk-input" style={{ height: 52 }} />
      </SkStack>
      <AuthSubmit />
      <SkLine className="sk-line--sm" style={{ width: 140 }} />
    </AuthScreenSkeleton>
  );
}
