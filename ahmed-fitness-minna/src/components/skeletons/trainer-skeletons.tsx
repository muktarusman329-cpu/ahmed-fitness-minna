import {
  SkeletonRegion,
  SkBlock,
  SkButton,
  SkCard,
  SkCircle,
  SkLine,
  SkListRows,
  SkPill,
  SkRow,
  SkStack,
  SkTable,
  SkText,
} from "@/components/skeletons/primitives";

function TrainerPanelHeadingSkeleton({ action = true }: { action?: boolean }) {
  return (
    <SkRow justify="between">
      <SkStack gap={8}>
        <SkLine className="sk-line--sm" style={{ width: 118 }} />
        <SkLine className="sk-line--lg" style={{ width: 210 }} />
      </SkStack>
      {action ? <SkButton width={116} /> : null}
    </SkRow>
  );
}

export function TrainerDashboardSkeleton() {
  return (
    <>
      <SkeletonRegion name="trainer-dashboard" label="Loading trainer overview">
        <div className="trainer-workspace">
          <section className="trainer-hero">
            <div className="trainer-hero__identity">
              <SkCircle size={92} />
              <SkStack gap={9}>
                <SkLine className="sk-line--sm" style={{ width: 124 }} />
                <SkLine className="sk-line--xl" style={{ width: 220 }} />
                <SkRow>
                  <SkPill width={78} />
                  <SkPill width={96} />
                  <SkPill width={70} />
                </SkRow>
              </SkStack>
            </div>
            <div className="trainer-hero__aside">
              <SkLine style={{ width: "min(300px, 86%)" }} />
              <SkButton width={150} />
            </div>
          </section>

          <section className="trainer-stat-grid">
            {Array.from({ length: 3 }, (_, index) => (
              <article className="trainer-stat" key={index}>
                <SkCircle size={32} />
                <SkLine className="sk-line--sm" style={{ width: 104 }} />
                <SkLine className="sk-line--xl" style={{ width: 76 }} />
              </article>
            ))}
          </section>

          <div className="trainer-layout">
            <section className="trainer-panel trainer-panel--members">
              <TrainerPanelHeadingSkeleton />
              <SkListRows rows={5} />
            </section>
            <section className="trainer-panel">
              <TrainerPanelHeadingSkeleton action={false} />
              <SkStack gap={10}>
                {Array.from({ length: 5 }, (_, index) => (
                  <SkRow justify="between" key={index}>
                    <SkLine className="sk-line--sm" style={{ width: 92 }} />
                    <SkLine className="sk-line--sm" style={{ width: 128 }} />
                  </SkRow>
                ))}
              </SkStack>
            </section>
          </div>

          <section className="trainer-panel">
            <TrainerPanelHeadingSkeleton action={false} />
            <dl className="trainer-details">
              {Array.from({ length: 4 }, (_, index) => (
                <SkStack gap={6} key={index}>
                  <SkLine className="sk-line--sm" style={{ width: 96 }} />
                  <SkLine style={{ width: 180 }} />
                </SkStack>
              ))}
            </dl>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function TrainerMembersSkeleton() {
  return (
    <>
      <SkeletonRegion name="trainer-members" label="Loading assigned members">
        <div className="trainer-members-page">
          <SkLine className="sk-line--sm" style={{ width: 128 }} />
          <section className="trainer-members-summary">
            <SkStack gap={9}>
              <SkLine className="sk-line--sm" style={{ width: 132 }} />
              <SkLine className="sk-line--lg" style={{ width: 250 }} />
              <SkLine style={{ width: "min(460px, 90%)" }} />
            </SkStack>
            <SkCircle size={58} />
          </section>
          <div className="trainer-member-grid">
            {Array.from({ length: 6 }, (_, index) => (
              <article className="trainer-member-card" key={index}>
                <SkCircle size={48} />
                <SkStack gap={7}>
                  <SkLine style={{ width: "70%" }} />
                  <SkLine className="sk-line--sm" style={{ width: "52%" }} />
                </SkStack>
                <SkLine className="sk-line--sm" style={{ width: 84 }} />
              </article>
            ))}
          </div>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function TrainerMemberDetailSkeleton() {
  return (
    <>
      <SkeletonRegion name="trainer-member-detail" label="Loading assigned member profile">
        <div className="trainer-member-page">
          <SkLine className="sk-line--sm" style={{ width: 118 }} />
          <section className="trainer-member-profile">
            <SkCircle size={92} />
            <SkStack gap={9}>
              <SkLine className="sk-line--sm" style={{ width: 116 }} />
              <SkLine className="sk-line--xl" style={{ width: 240 }} />
              <SkRow>
                <SkPill width={84} />
                <SkPill width={70} />
              </SkRow>
            </SkStack>
          </section>
          <div className="trainer-member-page__grid">
            {Array.from({ length: 2 }, (_, index) => (
              <section className="trainer-panel" key={index}>
                <TrainerPanelHeadingSkeleton action={false} />
                <dl className="trainer-details trainer-details--member">
                  {Array.from({ length: 4 }, (_, rowIndex) => (
                    <SkStack gap={6} key={rowIndex}>
                      <SkLine className="sk-line--sm" style={{ width: 92 }} />
                      <SkLine style={{ width: 150 }} />
                    </SkStack>
                  ))}
                </dl>
                <SkLine className="sk-line--sm" style={{ width: "82%" }} />
              </section>
            ))}
          </div>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function TrainerProfileSkeleton() {
  return (
    <>
      <SkeletonRegion name="trainer-profile" label="Loading your trainer profile">
        <section className="people-card profile-picture-card">
          <div className="profile-picture-card__identity">
            <SkCircle size={104} />
            <SkStack gap={8}>
              <SkLine className="sk-line--lg" style={{ width: 190 }} />
              <SkLine className="sk-line--sm" style={{ width: 220 }} />
              <SkPill width={82} />
            </SkStack>
          </div>
          <div className="profile-picture-card__controls">
            <SkRow>
              <SkButton width={150} />
              <SkButton width={130} />
            </SkRow>
            <SkLine className="sk-line--sm" style={{ width: "min(360px, 90%)" }} />
          </div>
        </section>
      </SkeletonRegion>
    </>
  );
}

function TrainingToolbarSkeleton() {
  return (
    <div className="training-toolbar">
      <SkRow>
        <SkBlock className="sk-input" style={{ width: 220 }} />
        <SkButton width={120} />
      </SkRow>
      <SkButton width={144} />
    </div>
  );
}

export function TrainerPlansSkeleton() {
  return (
    <>
      <SkeletonRegion name="trainer-plans" label="Loading workout plans">
        <div className="training-page">
          <section className="training-section">
            <TrainerPanelHeadingSkeleton />
            <TrainingToolbarSkeleton />
            <div className="training-plan-grid">
              {Array.from({ length: 4 }, (_, index) => (
                <SkCard key={index}>
                  <SkRow justify="between">
                    <SkStack gap={7}>
                      <SkLine className="sk-line--sm" style={{ width: 110 }} />
                      <SkLine className="sk-line--lg" style={{ width: 170 }} />
                    </SkStack>
                    <SkPill width={72} />
                  </SkRow>
                  <SkLine style={{ width: "58%" }} />
                  <SkStack gap={8}>
                    {Array.from({ length: 3 }, (_, rowIndex) => (
                      <SkRow key={rowIndex}>
                        <SkCircle size={22} />
                        <SkLine style={{ width: `${64 - rowIndex * 8}%` }} />
                      </SkRow>
                    ))}
                  </SkStack>
                  <SkRow>
                    <SkButton width={110} />
                    <SkButton width={96} />
                  </SkRow>
                </SkCard>
              ))}
            </div>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function TrainerScheduleSkeleton() {
  return (
    <>
      <SkeletonRegion name="trainer-schedule" label="Loading training schedule">
        <div className="training-page">
          <section className="training-section">
            <TrainerPanelHeadingSkeleton />
            <TrainingToolbarSkeleton />
            <div className="training-schedule-groups">
              {Array.from({ length: 2 }, (_, groupIndex) => (
                <div className="training-schedule-group" key={groupIndex}>
                  <SkLine className="sk-line--sm" style={{ width: 132 }} />
                  <div className="training-session-list">
                    {Array.from({ length: 3 }, (_, rowIndex) => (
                      <SkCard key={rowIndex}>
                        <SkRow>
                          <SkCircle size={38} />
                          <SkStack gap={7} className="training-session__body">
                            <SkLine style={{ width: `${60 + (rowIndex % 2) * 12}%` }} />
                            <SkLine className="sk-line--sm" style={{ width: "36%" }} />
                          </SkStack>
                          <SkButton width={96} />
                        </SkRow>
                      </SkCard>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function TrainerProgressSkeleton() {
  return (
    <>
      <SkeletonRegion name="trainer-progress" label="Loading member progress">
        <div className="training-page">
          <section className="training-section">
            <TrainerPanelHeadingSkeleton />
            <TrainingToolbarSkeleton />
            <div className="training-progress-grid">
              {Array.from({ length: 3 }, (_, index) => (
                <SkCard className="training-progress-card" key={index}>
                  <SkRow justify="between">
                    <SkStack gap={7}>
                      <SkLine className="sk-line--sm" style={{ width: 104 }} />
                      <SkLine className="sk-line--lg" style={{ width: 160 }} />
                    </SkStack>
                    <SkPill width={68} />
                  </SkRow>
                  <div className="training-metric-grid">
                    {Array.from({ length: 4 }, (_, metricIndex) => (
                      <SkStack gap={6} key={metricIndex}>
                        <SkLine className="sk-line--sm" style={{ width: 66 }} />
                        <SkLine style={{ width: 54 }} />
                      </SkStack>
                    ))}
                  </div>
                  <SkText lines={2} />
                </SkCard>
              ))}
            </div>
          </section>
        </div>
      </SkeletonRegion>
    </>
  );
}

export function ReceptionCheckInSkeleton() {
  return (
    <SkeletonRegion name="reception-checkin" label="Loading the check-in desk">
      <SkStack gap={18}>
        <SkStack gap={9}>
          <SkLine className="sk-line--sm" style={{ width: 132 }} />
          <SkLine className="sk-line--xl" style={{ width: 250 }} />
          <SkLine style={{ width: "min(480px, 90%)" }} />
        </SkStack>
        <div className="reception-desk">
          <SkCard className="reception-checkin">
            <SkRow justify="between">
              <SkStack gap={9}>
                <SkLine className="sk-line--sm" style={{ width: 120 }} />
                <SkLine className="sk-line--lg" style={{ width: 210 }} />
              </SkStack>
              <SkPill width={104} />
            </SkRow>
            <SkRow>
              <SkPill width={90} />
              <SkPill width={84} />
            </SkRow>
            <div className="reception-scan-panel">
              <SkBlock className="sk-block" style={{ height: 330 }} />
              <SkStack gap={12}>
                <SkButton width={150} />
                <SkLine style={{ width: "100%" }} />
              </SkStack>
            </div>
          </SkCard>
          <SkCard className="reception-activity">
            <SkRow justify="between">
              <SkLine className="sk-line--lg" style={{ width: 150 }} />
              <SkLine className="sk-line--sm" style={{ width: 62 }} />
            </SkRow>
            <SkStack gap={13}>
              {Array.from({ length: 5 }, (_, index) => (
                <SkRow key={index}>
                  <SkCircle size={30} />
                  <SkLine style={{ width: "60%" }} />
                  <SkLine className="sk-line--sm" style={{ width: 44 }} />
                </SkRow>
              ))}
            </SkStack>
          </SkCard>
        </div>
      </SkStack>
    </SkeletonRegion>
  );
}

export function ReceptionDeskSkeleton() {
  return (
    <SkeletonRegion name="reception-desk" label="Loading the entrance desk">
      <div className="reception-dashboard">
        <section className="reception-summary">
          {Array.from({ length: 3 }, (_, index) => (
            <SkCard className="reception-summary__card" key={index}>
              <SkStack gap={10}>
                <SkCircle size={28} />
                <SkLine className="sk-line--sm" style={{ width: 108 }} />
                <SkLine className="sk-line--xl" style={{ width: 96 }} />
                <SkLine className="sk-line--sm" style={{ width: 132 }} />
              </SkStack>
            </SkCard>
          ))}
        </section>
        <section className="reception-checkin">
          <SkRow justify="between">
            <SkStack gap={9}>
              <SkLine className="sk-line--sm" style={{ width: 148 }} />
              <SkLine className="sk-line--lg" style={{ width: 230 }} />
              <SkLine style={{ width: "min(520px, 92%)" }} />
            </SkStack>
            <SkPill width={104} />
          </SkRow>
          <SkRow>
            <SkPill width={90} />
            <SkPill width={84} />
          </SkRow>
          <div className="reception-scan-panel">
            <SkBlock className="sk-block" style={{ height: 260 }} />
            <SkRow>
              <SkButton width={130} />
              <SkButton width={150} />
            </SkRow>
          </div>
        </section>
        <section className="reception-records">
          <SkRow justify="between">
            <SkStack gap={8}>
              <SkLine className="sk-line--sm" style={{ width: 96 }} />
              <SkLine className="sk-line--lg" style={{ width: 220 }} />
            </SkStack>
            <SkButton width={150} />
          </SkRow>
          <SkTable columns={4} rows={7} template="minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)" />
        </section>
      </div>
    </SkeletonRegion>
  );
}

export function ReceptionProfileSkeleton() {
  return (
    <SkeletonRegion name="reception-profile" label="Loading your reception profile">
      <section className="people-card profile-picture-card">
        <div className="profile-picture-card__identity">
          <SkCircle size={104} />
          <SkStack gap={8}>
            <SkLine className="sk-line--lg" style={{ width: 190 }} />
            <SkLine className="sk-line--sm" style={{ width: 220 }} />
            <SkPill width={82} />
          </SkStack>
        </div>
        <div className="profile-picture-card__controls">
          <SkRow>
            <SkButton width={150} />
            <SkButton width={130} />
          </SkRow>
          <SkLine className="sk-line--sm" style={{ width: "min(360px, 90%)" }} />
        </div>
      </section>
    </SkeletonRegion>
  );
}

