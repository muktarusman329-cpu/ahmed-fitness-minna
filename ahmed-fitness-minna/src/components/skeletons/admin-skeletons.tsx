import {
  SkBlock,
  SkButton,
  SkCard,
  SkCardHeading,
  SkChart,
  SkCircle,
  SkField,
  SkForm,
  SkLine,
  SkListRows,
  SkPill,
  SkeletonRegion,
  SkRow,
  SkStack,
  SkTable,
  SkText,
} from "@/components/skeletons/primitives";

function PageHeadingSkeleton() {
  return (
    <div className="admin-page-heading">
      <SkStack gap={8}>
        <SkLine className="sk-line--sm" style={{ width: 128 }} />
        <SkLine className="sk-line--xl" style={{ width: "min(380px, 78%)" }} />
        <SkLine style={{ width: "min(560px, 94%)" }} />
      </SkStack>
    </div>
  );
}

function PeopleCardHeadingSkeleton({ count = true }: { count?: boolean }) {
  return (
    <SkRow justify="between">
      <SkStack gap={8}>
        <SkLine className="sk-line--sm" style={{ width: 128 }} />
        <SkLine className="sk-line--lg" style={{ width: 220 }} />
      </SkStack>
      {count ? <SkLine className="sk-line--sm" style={{ width: 88 }} /> : null}
    </SkRow>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-dashboard" label="Loading the business dashboard">
        <div className="admin-dashboard admin-dashboard--premium">
          <section className="dash-hero">
            <div className="dash-hero__body sk-on-dark">
              <SkStack gap={14}>
                <SkLine className="sk-line--sm" style={{ width: 150 }} />
                <SkLine className="sk-line--xl" style={{ width: "min(66%, 360px)" }} />
                <SkLine style={{ width: "min(92%, 430px)" }} />
                <SkLine style={{ width: "min(74%, 350px)" }} />
                <SkRow>
                  <SkPill width={130} />
                  <SkPill width={104} />
                </SkRow>
              </SkStack>
            </div>
            <div className="dash-hero__media">
              <SkBlock className="sk-fill sk-dark-block" />
            </div>
          </section>

          <section className="dash-analytics">
            <section className="admin-card admin-chart">
              <SkCardHeading />
              <SkRow>
                <SkPill width={72} />
                <SkPill width={86} />
                <SkPill width={78} />
              </SkRow>
              <SkRow>
                <SkLine style={{ width: 150 }} />
                <SkLine className="sk-line--sm" style={{ width: 92 }} />
              </SkRow>
              <SkChart height={226} />
            </section>
            <div className="dash-metric-grid">
              {Array.from({ length: 4 }, (_, index) => (
                <article className="dash-metric" key={index}>
                  <SkRow justify="between">
                    <SkLine className="sk-line--sm" style={{ width: 94 }} />
                    <SkCircle size={30} />
                  </SkRow>
                  <SkLine className="sk-line--xl" style={{ width: 118 }} />
                  <SkLine className="sk-line--sm" style={{ width: 76 }} />
                </article>
              ))}
            </div>
          </section>

          <dl className="dash-stat-strip">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index}>
                <SkCircle size={26} />
                <SkLine className="sk-line--sm" style={{ width: 96 }} />
                <SkLine style={{ width: 64 }} />
              </div>
            ))}
          </dl>

          <article className="admin-card dash-shortcuts dash-shortcuts--bar">
            <SkCardHeading action={false} />
            <div className="dash-shortcuts__list">
              {Array.from({ length: 4 }, (_, index) => (
                <div className="dash-shortcut" key={index}>
                  <SkCircle size={38} />
                  <SkStack gap={6} className="dash-shortcut__copy">
                    <SkLine style={{ width: `${62 + (index % 2) * 14}%` }} />
                    <SkLine className="sk-line--sm" style={{ width: "46%" }} />
                  </SkStack>
                </div>
              ))}
            </div>
          </article>

          <section className="dash-operations">
            <article className="admin-card dash-activity">
              <SkCardHeading />
              <SkListRows rows={5} />
            </article>
            <aside className="dash-aside">
              <article className="admin-card dash-top-members">
                <SkCardHeading action={false} />
                <SkListRows rows={4} />
              </article>
            </aside>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function AdminAttendanceSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-attendance" label="Loading attendance records">
        <PageHeadingSkeleton />
        <div className="reception-dashboard">
          <section className="reception-summary">
            {Array.from({ length: 3 }, (_, index) => (
              <SkCard key={index} className="reception-summary__card">
                <SkStack gap={10}>
                  <SkCircle size={28} />
                  <SkLine className="sk-line--sm" style={{ width: 108 }} />
                  <SkLine className="sk-line--xl" style={{ width: 96 }} />
                  <SkLine className="sk-line--sm" style={{ width: 132 }} />
                </SkStack>
              </SkCard>
            ))}
          </section>
          <section className="reception-records">
            <SkRow justify="between">
              <SkStack gap={8}>
                <SkLine className="sk-line--sm" style={{ width: 96 }} />
                <SkLine className="sk-line--lg" style={{ width: 220 }} />
              </SkStack>
              <SkButton width={150} />
            </SkRow>
            <SkTable
              columns={4}
              rows={7}
              template="minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)"
            />
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function AdminLeadsSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-leads" label="Loading enquiries and newsletter subscribers">
        <PageHeadingSkeleton />
        <section className="people-card">
          <PeopleCardHeadingSkeleton />
          <SkTable columns={4} rows={5} template="minmax(0, 1.3fr) minmax(0, 0.8fr) minmax(0, 1.6fr) minmax(0, 0.9fr)" />
        </section>
        <section className="people-card">
          <PeopleCardHeadingSkeleton />
          <SkLine style={{ width: "min(640px, 96%)" }} />
          <SkTable columns={5} rows={5} firstCellLines={1} />
        </section>
      </SkeletonRegion>
    </>
  );
}

export function AdminMembersSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-members" label="Loading member records">
        <PageHeadingSkeleton />
        <section className="people-card">
          <PeopleCardHeadingSkeleton />
          <div className="people-search">
            <SkField label="150px" />
            <SkField label="92px" />
            <SkButton width={148} />
          </div>
          <SkTable
            columns={5}
            rows={6}
            template="minmax(0, 1.7fr) minmax(0, 0.9fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.7fr)"
          />
          <SkRow justify="between">
            <SkLine className="sk-line--sm" style={{ width: 72 }} />
            <SkLine className="sk-line--sm" style={{ width: 120 }} />
            <SkLine className="sk-line--sm" style={{ width: 48 }} />
          </SkRow>
        </section>
        <section className="people-card">
          <SkStack gap={10}>
            <SkLine className="sk-line--sm" style={{ width: 176 }} />
            <SkLine className="sk-line--lg" style={{ width: 190 }} />
            <SkLine style={{ width: "min(520px, 94%)" }} />
          </SkStack>
          <SkForm fields={3} />
        </section>
      </SkeletonRegion>
    </>
  );
}

export function AdminMemberDetailSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-member-detail" label="Loading member profile">
        <PageHeadingSkeleton />
        <SkLine className="sk-line--sm" style={{ width: 128 }} />
        <div className="people-overview">
          <SkCard className="people-card">
            <SkStack gap={10}>
              <SkLine className="sk-line--sm" style={{ width: 84 }} />
              <SkLine className="sk-line--lg" style={{ width: 210 }} />
            </SkStack>
            <div className="people-facts">
              {Array.from({ length: 4 }, (_, index) => (
                <SkStack gap={6} key={index}>
                  <SkLine className="sk-line--sm" style={{ width: 86 }} />
                  <SkLine style={{ width: 130 }} />
                </SkStack>
              ))}
            </div>
            <SkButton width={180} />
          </SkCard>
          <SkCard className="people-card">
            <SkStack gap={10}>
              <SkLine className="sk-line--sm" style={{ width: 106 }} />
              <SkLine className="sk-line--lg" style={{ width: 190 }} />
            </SkStack>
            <SkForm fields={6} columns={2} />
          </SkCard>
        </div>
        <section className="people-card">
          <SkCardHeading action={false} />
          <SkListRows rows={3} />
        </section>
        <section className="people-empty-grid">
          {Array.from({ length: 2 }, (_, index) => (
            <SkCard className="people-card" key={index}>
              <SkCardHeading action={false} />
              <SkTable columns={4} rows={3} firstCellLines={1} />
            </SkCard>
          ))}
        </section>
      </SkeletonRegion>
    </>
  );
}

export function AdminMembershipPlansSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-membership-plans" label="Loading membership plans">
        <PageHeadingSkeleton />
        <div className="people-search membership-filter">
          <SkField label="96px" />
          <SkField label="86px" />
          <SkButton width={128} />
        </div>
        <section className="people-card">
          <PeopleCardHeadingSkeleton />
          <div className="membership-plan-list">
            {Array.from({ length: 3 }, (_, index) => (
              <SkCard className="membership-plan-card" key={index}>
                <SkRow justify="between">
                  <SkStack gap={8}>
                    <SkPill width={70} />
                    <SkLine className="sk-line--lg" style={{ width: 180 }} />
                  </SkStack>
                  <SkLine style={{ width: 96 }} />
                </SkRow>
                <SkText lines={2} />
                <SkLine className="sk-line--sm" style={{ width: 96 }} />
                <SkRow>
                  <SkPill width={112} />
                  <SkPill width={86} />
                </SkRow>
              </SkCard>
            ))}
          </div>
        </section>
      </SkeletonRegion>
    </>
  );
}

export function AdminPaymentsSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-payments" label="Loading payment history">
        <PageHeadingSkeleton />
        <div className="people-search membership-filter membership-filter--payments">
          <SkField label="120px" />
          <SkField label="88px" />
          <SkField label="42px" />
          <SkField label="30px" />
          <SkButton width={132} />
        </div>
        <section className="people-card">
          <PeopleCardHeadingSkeleton />
          <SkTable
            columns={6}
            rows={6}
            template="minmax(0, 1.4fr) minmax(0, 0.9fr) minmax(0, 0.8fr) minmax(0, 0.8fr) minmax(0, 1.2fr) minmax(0, 1fr)"
          />
          <SkRow justify="between">
            <SkLine className="sk-line--sm" style={{ width: 72 }} />
            <SkLine className="sk-line--sm" style={{ width: 120 }} />
            <SkLine className="sk-line--sm" style={{ width: 48 }} />
          </SkRow>
        </section>
      </SkeletonRegion>
    </>
  );
}

export function AdminSubscriptionsSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-subscriptions" label="Loading subscriptions">
        <PageHeadingSkeleton />
        <div className="people-search membership-filter">
          <SkField label="140px" />
          <SkField label="104px" />
          <SkButton width={156} />
        </div>
        <section className="people-card">
          <PeopleCardHeadingSkeleton />
          <SkTable
            columns={5}
            rows={6}
            template="minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 0.9fr) minmax(0, 1fr) minmax(0, 0.9fr)"
          />
          <SkRow justify="between">
            <SkLine className="sk-line--sm" style={{ width: 72 }} />
            <SkLine className="sk-line--sm" style={{ width: 120 }} />
            <SkLine className="sk-line--sm" style={{ width: 48 }} />
          </SkRow>
        </section>
      </SkeletonRegion>
    </>
  );
}

export function AdminStaffSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-staff" label="Loading staff directory">
        <PageHeadingSkeleton />
        <section className="people-card">
          <PeopleCardHeadingSkeleton />
          <div className="people-staff-list">
            {Array.from({ length: 4 }, (_, index) => (
              <SkCard className="people-staff-card" key={index}>
                <SkRow justify="between">
                  <SkStack gap={7}>
                    <SkLine className="sk-line--lg" style={{ width: 170 }} />
                    <SkLine className="sk-line--sm" style={{ width: 210 }} />
                  </SkStack>
                  <SkPill width={74} />
                </SkRow>
                <SkRow>
                  <SkPill width={110} />
                  <SkPill width={92} />
                  <SkPill width={96} />
                </SkRow>
                <SkButton width={150} />
              </SkCard>
            ))}
          </div>
        </section>
        <section className="people-card">
          <SkStack gap={10}>
            <SkLine className="sk-line--sm" style={{ width: 120 }} />
            <SkLine className="sk-line--lg" style={{ width: 200 }} />
          </SkStack>
          <SkForm fields={3} />
        </section>
      </SkeletonRegion>
    </>
  );
}

export function AdminTrainersSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-trainers" label="Loading trainer profiles">
        <PageHeadingSkeleton />
        <section className="people-card">
          <PeopleCardHeadingSkeleton />
          <div className="people-staff-list">
            {Array.from({ length: 3 }, (_, index) => (
              <SkCard className="people-staff-card" key={index}>
                <SkRow justify="between">
                  <SkStack gap={7}>
                    <SkLine className="sk-line--lg" style={{ width: 180 }} />
                    <SkLine className="sk-line--sm" style={{ width: 220 }} />
                  </SkStack>
                  <SkPill width={74} />
                </SkRow>
                <SkLine style={{ width: "min(520px, 94%)" }} />
                <SkLine className="sk-line--sm" style={{ width: 180 }} />
                <SkRow>
                  <SkButton width={140} />
                  <SkButton width={120} />
                </SkRow>
              </SkCard>
            ))}
          </div>
        </section>
      </SkeletonRegion>
    </>
  );
}

export function AdminProfileSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-profile" label="Loading your profile">
        <PageHeadingSkeleton />
        <section className="profile-picture-card people-card">
          <div className="profile-picture-card__identity">
            <SkCircle size={112} />
            <SkStack gap={8}>
              <SkLine className="sk-line--lg" style={{ width: 190 }} />
              <SkLine className="sk-line--sm" style={{ width: 220 }} />
              <SkPill width={80} />
            </SkStack>
          </div>
          <div className="profile-picture-card__controls">
            <SkRow>
              <SkButton width={160} />
              <SkButton width={140} />
            </SkRow>
            <SkLine className="sk-line--sm" style={{ width: "min(380px, 92%)" }} />
          </div>
        </section>
      </SkeletonRegion>
    </>
  );
}

export function AdminSettingsSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-settings" label="Loading website settings">
        <div className="cms-settings">
          <header className="cms-settings__header">
            <SkStack gap={10}>
              <SkLine className="sk-line--sm" style={{ width: 132 }} />
              <SkLine className="sk-line--xl" style={{ width: "min(420px, 82%)" }} />
              <SkLine style={{ width: "min(620px, 96%)" }} />
            </SkStack>
            <SkRow>
              <SkPill width={96} />
              <SkPill width={120} />
            </SkRow>
          </header>
          <div className="cms-settings__layout">
            <nav className="website-settings-nav" aria-hidden="true">
              {Array.from({ length: 7 }, (_, index) => (
                <SkLine key={index} style={{ width: `${64 + (index % 3) * 10}%`, height: 34 }} />
              ))}
            </nav>
            <main className="cms-settings__main">
              <section className="cms-overview__identity">
                <SkCircle size={64} />
                <SkStack gap={8}>
                  <SkLine className="sk-line--sm" style={{ width: 138 }} />
                  <SkLine className="sk-line--lg" style={{ width: 240 }} />
                  <SkRow>
                    <SkPill width={78} />
                    <SkPill width={90} />
                  </SkRow>
                </SkStack>
              </section>
              <div className="cms-overview__grid">
                {Array.from({ length: 6 }, (_, index) => (
                  <SkCard className="cms-category" key={index}>
                    <SkRow justify="between">
                      <SkCircle size={36} />
                      <SkPill width={54} />
                    </SkRow>
                    <SkLine style={{ width: "70%" }} />
                    <SkLine className="sk-line--sm" style={{ width: "88%" }} />
                  </SkCard>
                ))}
              </div>
              <div className="cms-overview__lower">
                {Array.from({ length: 2 }, (_, index) => (
                  <SkCard className="cms-panel" key={index}>
                    <SkCardHeading action={false} />
                    <SkText lines={3} />
                  </SkCard>
                ))}
              </div>
            </main>
          </div>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function AdminSettingsSectionSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-settings-section" label="Loading website configuration">
        <div className="cms-settings">
          <header className="cms-settings__header">
            <SkStack gap={10}>
              <SkLine className="sk-line--sm" style={{ width: 146 }} />
              <SkLine className="sk-line--xl" style={{ width: "min(360px, 78%)" }} />
              <SkLine style={{ width: "min(580px, 94%)" }} />
            </SkStack>
            <SkRow>
              <SkPill width={96} />
              <SkPill width={120} />
            </SkRow>
          </header>
          <div className="cms-settings__layout">
            <nav className="website-settings-nav" aria-hidden="true">
              {Array.from({ length: 7 }, (_, index) => (
                <SkLine key={index} style={{ width: `${64 + (index % 3) * 10}%`, height: 34 }} />
              ))}
            </nav>
            <main className="cms-settings__main">
              <section className="cms-panel">
                <SkCardHeading action={false} />
                <SkForm fields={6} columns={2} />
              </section>
            </main>
          </div>
        </div>
      </SkeletonRegion>
    </>
  );
}

/**
 * Mirrors `AdminSecuritySettings`: three stacked cards whose heights stay close to the real
 * layout so the shell does not jump when the settings page replaces this placeholder.
 */
export function AdminSecuritySettingsSkeleton() {
  return (
    <>
      <SkeletonRegion name="admin-security" label="Loading security settings">
        <PageHeadingSkeleton />
        <div className="admin-security">
          <section className="admin-card admin-security__card">
            <SkCardHeading action />
            <SkText lines={2} widths={["88%", "64%"]} />
            <SkBlock className="sk-button" style={{ width: 220, height: 38 }} />
          </section>
          <section className="admin-card admin-security__card">
            <SkCardHeading action={false} />
            <SkText lines={2} widths={["92%", "58%"]} />
            <SkForm fields={3} />
            <SkBlock className="sk-block" style={{ width: "min(300px, 80%)", height: 20 }} />
          </section>
          <section className="admin-card admin-security__card">
            <SkCardHeading action={false} />
            <SkStack gap={16}>
              {[0, 1, 2, 3].map((index) => (
                <SkRow key={index} justify="between">
                  <SkLine className="sk-line--sm" style={{ width: 132 }} />
                  <SkLine style={{ width: `${46 + (index % 3) * 12}%` }} />
                </SkRow>
              ))}
            </SkStack>
            <SkBlock
              className="sk-block"
              style={{ width: "100%", height: 72, borderRadius: "var(--radius-control)" }}
            />
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}
