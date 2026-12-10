import {
  SkeletonRegion,
  SkBlock,
  SkButton,
  SkCard,
  SkCardHeading,
  SkCircle,
  SkForm,
  SkLine,
  SkPill,
  SkRow,
  SkStack,
  SkTable,
  SkText,
} from "@/components/skeletons/primitives";

export function MemberOverviewSkeleton() {
  return (
    <>
      <SkeletonRegion name="member-overview" label="Loading your member overview">
        <div className="member-overview">
          <section className="member-overview__welcome">
            <SkStack gap={12}>
              <SkLine className="sk-line--sm" style={{ width: 146 }} />
              <SkLine className="sk-line--xl" style={{ width: "min(420px, 82%)" }} />
              <SkLine style={{ width: "min(540px, 94%)" }} />
              <SkRow>
                <SkCircle size={52} />
                <SkStack gap={6}>
                  <SkLine style={{ width: 160 }} />
                  <SkLine className="sk-line--sm" style={{ width: 110 }} />
                </SkStack>
              </SkRow>
            </SkStack>
          </section>

          <section className="member-overview__summary">
            {Array.from({ length: 4 }, (_, index) => (
              <article className="member-overview-card" key={index}>
                <SkRow justify="between">
                  <SkCircle size={36} />
                  <SkPill width={64} />
                </SkRow>
                <SkLine className="sk-line--sm" style={{ width: 118 }} />
                <SkLine className="sk-line--lg" style={{ width: "72%" }} />
                <SkText lines={2} />
                <SkLine className="sk-line--sm" style={{ width: 96 }} />
              </article>
            ))}
          </section>

          <section className="member-access-strip">
            <SkCircle size={46} />
            <SkStack gap={8} className="member-access-strip__copy">
              <SkLine className="sk-line--sm" style={{ width: 132 }} />
              <SkLine className="sk-line--lg" style={{ width: "min(320px, 70%)" }} />
              <SkLine className="sk-line--sm" style={{ width: "min(380px, 80%)" }} />
            </SkStack>
            <SkButton width={140} />
          </section>

          <section className="member-overview__actions">
            <SkStack gap={8}>
              <SkLine className="sk-line--sm" style={{ width: 104 }} />
              <SkLine className="sk-line--lg" style={{ width: 210 }} />
            </SkStack>
            <div className="member-overview__action-grid">
              {Array.from({ length: 4 }, (_, index) => (
                <SkCard key={index}>
                  <SkCircle size={34} />
                  <SkLine style={{ width: "68%" }} />
                  <SkLine className="sk-line--sm" style={{ width: "88%" }} />
                </SkCard>
              ))}
            </div>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function MemberMembershipSkeleton() {
  return (
    <>
      <SkeletonRegion name="member-membership" label="Loading membership and payments">
        <div className="member-portal">
          <section className="member-membership-hero">
            <SkRow justify="between">
              <SkStack gap={10}>
                <SkLine className="sk-line--sm" style={{ width: 148 }} />
                <SkLine className="sk-line--xl" style={{ width: "min(360px, 80%)" }} />
              </SkStack>
              <SkPill width={106} />
            </SkRow>
            <dl className="member-membership-facts">
              {Array.from({ length: 4 }, (_, index) => (
                <SkStack gap={6} key={index}>
                  <SkLine className="sk-line--sm" style={{ width: 92 }} />
                  <SkLine style={{ width: 132 }} />
                </SkStack>
              ))}
            </dl>
            <SkRow>
              <SkButton width={170} />
              <SkButton width={140} />
            </SkRow>
          </section>

          <section className="member-portal-panel">
            <SkCardHeading />
            <div className="member-plan-grid">
              {Array.from({ length: 3 }, (_, index) => (
                <SkCard className="member-plan-card" key={index}>
                  <SkRow justify="between">
                    <SkLine className="sk-line--lg" style={{ width: 130 }} />
                    <SkPill width={68} />
                  </SkRow>
                  <SkLine style={{ width: 96 }} />
                  <SkLine className="sk-line--xl" style={{ width: 120 }} />
                  <SkText lines={3} widths={["88%", "76%", "64%"]} />
                  <SkButton width={150} />
                </SkCard>
              ))}
            </div>
          </section>

          <section className="member-portal-panel">
            <SkCardHeading />
            <div className="member-portal-table-wrap">
              <SkTable
                columns={4}
                rows={4}
                template="minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)"
              />
            </div>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function MemberTrainingSkeleton() {
  return (
    <>
      <SkeletonRegion name="member-training" label="Loading your training">
        <div className="training-page">
          <section className="training-hero">
            <SkStack gap={12}>
              <SkLine className="sk-line--sm" style={{ width: 138 }} />
              <SkLine className="sk-line--xl" style={{ width: "min(380px, 82%)" }} />
              <SkLine style={{ width: "min(500px, 94%)" }} />
              <SkRow>
                <SkPill width={122} />
                <SkPill width={102} />
              </SkRow>
            </SkStack>
            <SkCircle size={64} />
          </section>

          <div className="training-member-grid">
            {Array.from({ length: 3 }, (_, sectionIndex) => (
              <section className="training-section training-member-section" key={sectionIndex}>
                <SkCardHeading />
                <SkStack gap={12}>
                  {Array.from({ length: sectionIndex === 1 ? 4 : 2 }, (_, rowIndex) => (
                    <SkBlock key={rowIndex} className="sk-block" style={{ height: 86 }} />
                  ))}
                </SkStack>
              </section>
            ))}
          </div>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function MemberAccessSkeleton() {
  return (
    <>
      <SkeletonRegion name="member-access" label="Loading gym access and attendance">
        <div className="member-detail-page">
          <section className="member-detail-intro">
            <SkStack gap={10}>
              <SkLine className="sk-line--sm" style={{ width: 138 }} />
              <SkLine className="sk-line--lg" style={{ width: "min(320px, 80%)" }} />
              <SkLine style={{ width: "min(540px, 94%)" }} />
            </SkStack>
          </section>
          <section className="people-card attendance-member-panel member-attendance-panel">
            <SkRow justify="between">
              <SkStack gap={8}>
                <SkLine className="sk-line--sm" style={{ width: 96 }} />
                <SkLine className="sk-line--lg" style={{ width: 230 }} />
              </SkStack>
              <SkPill width={110} />
            </SkRow>
            <div className="attendance-member-pass">
              <div className="attendance-member-pass__code">
                <SkBlock className="sk-block" style={{ width: 208, height: 208 }} />
                <SkLine className="sk-line--sm" style={{ width: 168 }} />
                <SkRow>
                  <SkLine className="sk-line--sm" style={{ width: 84 }} />
                  <SkLine className="sk-line--sm" style={{ width: 84 }} />
                </SkRow>
              </div>
              <div className="attendance-member-pass__actions">
                <SkStack gap={10}>
                  <SkLine className="sk-line--sm" style={{ width: 128 }} />
                  <SkLine style={{ width: "88%" }} />
                  <SkLine className="sk-line--sm" style={{ width: "72%" }} />
                  <SkButton width={170} />
                </SkStack>
              </div>
            </div>
            <div className="member-attendance-history">
              <SkCardHeading />
              <SkTable columns={3} rows={4} template="minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr)" />
            </div>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function MemberProfileSkeleton() {
  return (
    <>
      <SkeletonRegion name="member-profile" label="Loading your profile">
        <div className="member-detail-page">
          <section className="member-detail-intro">
            <SkStack gap={10}>
              <SkLine className="sk-line--sm" style={{ width: 132 }} />
              <SkLine className="sk-line--lg" style={{ width: "min(300px, 78%)" }} />
              <SkLine style={{ width: "min(520px, 94%)" }} />
            </SkStack>
          </section>
          <section className="people-card profile-picture-card">
            <div className="profile-picture-card__identity">
              <SkCircle size={104} />
              <SkStack gap={8}>
                <SkLine className="sk-line--lg" style={{ width: 190 }} />
                <SkLine className="sk-line--sm" style={{ width: 220 }} />
              </SkStack>
            </div>
            <SkRow>
              <SkButton width={150} />
              <SkButton width={130} />
            </SkRow>
          </section>
          <section className="member-profile-page-form">
            <SkCard>
              <SkCardHeading action={false} />
              <SkForm fields={6} columns={2} />
            </SkCard>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function MemberSecuritySkeleton() {
  return (
    <>
      <SkeletonRegion name="member-security" label="Loading account security">
        <div className="member-detail-page member-security-page">
          <section className="member-detail-intro">
            <SkStack gap={10}>
              <SkLine className="sk-line--sm" style={{ width: 140 }} />
              <SkLine className="sk-line--lg" style={{ width: "min(310px, 80%)" }} />
              <SkLine style={{ width: "min(500px, 94%)" }} />
            </SkStack>
          </section>
          <section className="member-security-card">
            <SkCircle size={42} />
            <div className="member-security-card__content">
              <SkStack gap={10}>
                <SkLine className="sk-line--sm" style={{ width: 92 }} />
                <SkLine className="sk-line--lg" style={{ width: 200 }} />
                <SkLine style={{ width: "88%" }} />
                <SkLine className="sk-line--sm" style={{ width: 130 }} />
              </SkStack>
            </div>
          </section>
          <section className="member-security-note">
            <SkStack gap={8}>
              <SkLine className="sk-line--sm" style={{ width: 118 }} />
              <SkLine style={{ width: "min(520px, 92%)" }} />
              <SkLine className="sk-line--sm" style={{ width: "min(440px, 84%)" }} />
            </SkStack>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function MemberPaymentReturnSkeleton() {
  return (
    <>
      <SkeletonRegion name="member-payment-return" label="Loading payment result">
        <section className="member-payment-return__card">
          <SkCircle size={56} />
          <SkStack gap={12}>
            <SkLine className="sk-line--sm" style={{ width: 148 }} />
            <SkLine className="sk-line--xl" style={{ width: "min(360px, 84%)" }} />
            <SkLine style={{ width: "min(520px, 94%)" }} />
            <SkRow>
              <SkButton width={168} />
              <SkButton width={140} />
            </SkRow>
            <SkLine className="sk-line--sm" style={{ width: 190 }} />
          </SkStack>
        </section>
      </SkeletonRegion>
    </>
  );
}
