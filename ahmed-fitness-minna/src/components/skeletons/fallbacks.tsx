import {
  AdminLoadingShell,
  ReceptionLoadingShell,
  RoleLoadingShell,
} from "@/components/skeletons/chrome";
import { LoginSkeleton } from "@/components/skeletons/auth-skeletons";
import { ReceptionDeskSkeleton } from "@/components/skeletons/trainer-skeletons";
import {
  SkeletonRegion,
  SkBlock,
  SkButton,
  SkCard,
  SkCircle,
  SkLine,
  SkRow,
  SkStack,
  SkText,
} from "@/components/skeletons/primitives";

export function RootFallbackSkeleton() {
  return (
    <SkeletonRegion name="app-fallback" label="Loading LAMAR FITNESS">
      <div style={{ padding: "clamp(40px, 7vw, 80px) clamp(20px, 5vw, 64px)" }}>
        <SkStack gap={16}>
          <SkBlock className="sk-block" style={{ width: 160, height: 34 }} />
          <SkLine className="sk-line--xl" style={{ width: "min(480px, 82%)" }} />
          <SkLine style={{ width: "min(560px, 92%)" }} />
          <SkRow>
            <SkButton width={170} />
            <SkButton width={140} />
          </SkRow>
          <div className="sk-grid sk-grid--3" style={{ marginTop: 24 }}>
            {Array.from({ length: 3 }, (_, index) => (
              <SkCard key={index}>
                <SkCircle size={38} />
                <SkText lines={3} />
              </SkCard>
            ))}
          </div>
        </SkStack>
      </div>
    </SkeletonRegion>
  );
}

export function AdminFallbackSkeleton() {
  return (
    <AdminLoadingShell>
      <SkeletonRegion name="admin-fallback" label="Loading the administrative workspace">
        <div className="admin-page-heading">
          <SkStack gap={8}>
            <SkLine className="sk-line--sm" style={{ width: 128 }} />
            <SkLine className="sk-line--xl" style={{ width: "min(360px, 76%)" }} />
            <SkLine style={{ width: "min(520px, 92%)" }} />
          </SkStack>
        </div>
        <section className="people-card">
          <SkRow justify="between">
            <SkStack gap={8}>
              <SkLine className="sk-line--sm" style={{ width: 120 }} />
              <SkLine className="sk-line--lg" style={{ width: 210 }} />
            </SkStack>
            <SkLine className="sk-line--sm" style={{ width: 88 }} />
          </SkRow>
          {Array.from({ length: 4 }, (_, index) => (
            <SkCard key={index}>
              <SkRow justify="between">
                <SkStack gap={7}>
                  <SkLine style={{ width: 190 }} />
                  <SkLine className="sk-line--sm" style={{ width: 240 }} />
                </SkStack>
                <SkLine className="sk-line--sm" style={{ width: 72 }} />
              </SkRow>
            </SkCard>
          ))}
        </section>
      </SkeletonRegion>
    </AdminLoadingShell>
  );
}

export function MemberFallbackSkeleton() {
  return (
    <SkeletonRegion name="member-fallback" label="Loading your member workspace">
      <div className="member-overview">
          <section className="member-overview__welcome">
            <SkStack gap={12}>
              <SkLine className="sk-line--sm" style={{ width: 140 }} />
              <SkLine className="sk-line--xl" style={{ width: "min(400px, 80%)" }} />
              <SkLine style={{ width: "min(520px, 94%)" }} />
            </SkStack>
          </section>
          <section className="member-overview__summary">
            {Array.from({ length: 4 }, (_, index) => (
              <SkCard className="member-overview-card" key={index}>
                <SkCircle size={36} />
                <SkLine className="sk-line--sm" style={{ width: 110 }} />
                <SkLine style={{ width: "70%" }} />
                <SkText lines={2} />
              </SkCard>
            ))}
          </section>
        </div>
    </SkeletonRegion>
  );
}

export function RoleFallbackSkeleton() {
  return (
    <RoleLoadingShell>
      <SkeletonRegion name="role-fallback" label="Loading your trainer workspace">
        <div className="trainer-workspace">
          <section className="trainer-stat-grid">
            {Array.from({ length: 3 }, (_, index) => (
              <SkCard className="trainer-stat" key={index}>
                <SkCircle size={30} />
                <SkLine className="sk-line--sm" style={{ width: 100 }} />
                <SkLine style={{ width: 70 }} />
              </SkCard>
            ))}
          </section>
          <div className="trainer-layout">
            <SkCard className="trainer-panel trainer-panel--members">
              <SkLine className="sk-line--lg" style={{ width: 200 }} />
              <SkListFallback rows={4} />
            </SkCard>
            <SkCard className="trainer-panel">
              <SkLine className="sk-line--lg" style={{ width: 180 }} />
              <SkListFallback rows={4} />
            </SkCard>
          </div>
        </div>
      </SkeletonRegion>
    </RoleLoadingShell>
  );
}

function SkListFallback({ rows }: { rows: number }) {
  return (
    <div className="sk-list">
      {Array.from({ length: rows }, (_, index) => (
        <div className="sk-list__row" key={index}>
          <SkCircle size={34} />
          <SkStack gap={6} className="sk-list__body">
            <SkLine style={{ width: `${58 + (index % 3) * 8}%` }} />
            <SkLine className="sk-line--sm" style={{ width: "34%" }} />
          </SkStack>
        </div>
      ))}
    </div>
  );
}

export function AuthFallbackSkeleton() {
  return <LoginSkeleton />;
}

export function ReceptionFallbackSkeleton() {
  return (
    <ReceptionLoadingShell>
      <ReceptionDeskSkeleton />
    </ReceptionLoadingShell>
  );
}
