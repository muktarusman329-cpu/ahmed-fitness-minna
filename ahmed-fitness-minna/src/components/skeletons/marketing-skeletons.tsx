import {
  SkeletonRegion,
  SkBlock,
  SkButton,
  SkCard,
  SkCircle,
  SkField,
  SkLine,
  SkPill,
  SkRow,
  SkStack,
  SkText,
} from "@/components/skeletons/primitives";

function PageHeaderSkeleton({ width = 380 }: { width?: number }) {
  return (
    <header className="page-header">
      <div className="container page-header__inner">
        <SkLine className="sk-line--xl" style={{ width: `min(${width}px, 76%)` }} />
        <SkLine style={{ marginTop: 18, width: "min(540px, 92%)" }} />
      </div>
    </header>
  );
}

function SectionHeadingSkeleton({ width = 340 }: { width?: number }) {
  return (
    <SkRow justify="between" className="section-heading-skeleton">
      <SkStack gap={10}>
        <SkLine className="sk-line--xl" style={{ width: `min(${width}px, 80%)` }} />
        <SkLine style={{ width: "min(460px, 92%)" }} />
      </SkStack>
      <SkLine className="sk-line--sm" style={{ width: 104 }} />
    </SkRow>
  );
}

function CtaBandSkeleton() {
  return (
    <section className="cta-band">
      <div className="container cta-band__inner">
        <div className="cta-band__copy">
          <SkStack gap={16}>
            <SkLine className="sk-line--xl" style={{ width: "min(420px, 70%)" }} />
            <SkLine style={{ width: "min(300px, 55%)" }} />
            <SkButton width={200} />
          </SkStack>
        </div>
      </div>
    </section>
  );
}

function ProgramCardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <ul className="program-grid">
      {Array.from({ length: count }, (_, index) => (
        <li key={index}>
          <SkCard>
            <SkBlock className="sk-media sk-media--wide" />
            <SkStack gap={10}>
              <SkLine className="sk-line--sm" style={{ width: 84 }} />
              <SkLine className="sk-line--lg" style={{ width: "72%" }} />
              <SkText lines={2} />
            </SkStack>
          </SkCard>
        </li>
      ))}
    </ul>
  );
}

function TrainerCardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <ul className="trainer-grid">
      {Array.from({ length: count }, (_, index) => (
        <li key={index}>
          <SkCard>
            <SkBlock className="sk-media sk-media--tall" />
            <SkStack gap={8}>
              <SkLine className="sk-line--lg" style={{ width: "64%" }} />
              <SkLine className="sk-line--sm" style={{ width: "44%" }} />
            </SkStack>
          </SkCard>
        </li>
      ))}
    </ul>
  );
}

function PriceCardsSkeleton() {
  return (
    <ul className="price-grid">
      {Array.from({ length: 3 }, (_, index) => (
        <li key={index}>
          <article className="price-card">
            <SkLine className="sk-line--lg" style={{ width: "58%" }} />
            <SkLine style={{ width: "86%" }} />
            <SkLine className="sk-line--xl" style={{ width: "48%" }} />
            <SkText lines={4} widths={["82%", "70%", "76%", "60%"]} />
            <SkButton width={180} />
          </article>
        </li>
      ))}
    </ul>
  );
}

function SessionListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <ul className="session-list">
      {Array.from({ length: rows }, (_, index) => (
        <li className="session-card" key={index}>
          <SkLine className="sk-line--sm" style={{ width: 58 }} />
          <SkStack gap={7} className="session-card__body">
            <SkLine style={{ width: `${56 + (index % 3) * 10}%` }} />
            <SkLine className="sk-line--sm" style={{ width: "34%" }} />
          </SkStack>
        </li>
      ))}
    </ul>
  );
}

export function HomeSkeleton() {
  return (
    <SkeletonRegion name="marketing-home" label="Loading the LAMAR FITNESS home page">
      <section className="hero">
        <div className="container hero__grid">
          <div className="hero__copy">
            <SkStack gap={18}>
              <SkLine className="sk-line--sm" style={{ width: 168 }} />
              <SkLine className="sk-line--xl" style={{ width: "92%", height: 72 }} />
              <SkLine className="sk-line--xl" style={{ width: "68%", height: 72 }} />
              <SkLine style={{ width: "94%" }} />
              <SkLine style={{ width: "78%" }} />
              <SkRow>
                <SkButton width={190} />
                <SkButton width={150} />
              </SkRow>
            </SkStack>
          </div>
          <SkBlock className="sk-media" style={{ minHeight: 420 }} />
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="about-layout">
            <SkBlock className="sk-media sk-media--tall" />
            <SkStack gap={14}>
              <SkLine className="sk-line--sm" style={{ width: 150 }} />
              <SkLine className="sk-line--xl" style={{ width: "78%" }} />
              <SkText lines={4} />
              <SkButton width={150} />
            </SkStack>
          </div>
        </div>
      </section>

      <section className="section section--surface">
        <div className="container">
          <SectionHeadingSkeleton />
          <div className="feature-grid" style={{ marginTop: 28 }}>
            {Array.from({ length: 4 }, (_, index) => (
              <SkCard key={index}>
                <SkCircle size={44} />
                <SkLine className="sk-line--lg" style={{ width: "72%", marginTop: 16 }} />
                <SkText lines={2} className="sk-mt-10" />
              </SkCard>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionHeadingSkeleton width={360} />
          <div style={{ marginTop: 28 }}>
            <ProgramCardsSkeleton />
          </div>
        </div>
      </section>

      <section className="section section--surface">
        <div className="container">
          <SectionHeadingSkeleton width={260} />
          <div style={{ marginTop: 28 }}>
            <PriceCardsSkeleton />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionHeadingSkeleton width={300} />
          <div className="schedule-week" style={{ marginTop: 28 }}>
            {Array.from({ length: 3 }, (_, index) => (
              <section className="schedule-column" key={index}>
                <SkLine className="sk-line--sm" style={{ width: 90 }} />
                <SessionListSkeleton rows={3} />
              </section>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--surface">
        <div className="container">
          <SectionHeadingSkeleton width={220} />
          <div style={{ marginTop: 28 }}>
            <TrainerCardsSkeleton />
          </div>
        </div>
      </section>

      <div className="container" style={{ paddingBlock: 40 }}>
        <SkRow>
          <SkCard style={{ flex: 1 }}>
            <SkCircle size={40} />
            <SkText lines={2} />
          </SkCard>
          <SkCard style={{ flex: 1 }}>
            <SkCircle size={40} />
            <SkText lines={2} />
          </SkCard>
        </SkRow>
      </div>

      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function ProgramsSkeleton() {
  return (
    <SkeletonRegion name="marketing-programs" label="Loading training programs">
      <PageHeaderSkeleton width={360} />
      <section className="section">
        <div className="container">
          <ProgramCardsSkeleton count={6} />
        </div>
      </section>
      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function ProgramDetailSkeleton() {
  return (
    <SkeletonRegion name="marketing-program-detail" label="Loading program details">
      <PageHeaderSkeleton width={320} />
      <section className="section">
        <div className="container">
          <SkLine className="sk-line--sm" style={{ width: 118 }} />
          <div className="detail-layout" style={{ marginTop: 22 }}>
            <SkBlock className="sk-media" style={{ minHeight: 340 }} />
            <div className="detail-panel">
              <SkStack gap={12}>
                <SkLine className="sk-line--sm" style={{ width: 110 }} />
                <SkLine className="sk-line--lg" style={{ width: "72%" }} />
                <SkText lines={3} />
                <SkRow>
                  <SkPill width={86} />
                  <SkPill width={72} />
                </SkRow>
              </SkStack>
            </div>
          </div>
          <div className="detail-sessions">
            <SkLine className="sk-line--lg" style={{ width: 210 }} />
            <ul className="plain-sessions" style={{ marginTop: 18 }}>
              {Array.from({ length: 4 }, (_, index) => (
                <li key={index}>
                  <SkLine className="sk-line--sm" style={{ width: 76 }} />
                  <SkLine style={{ width: `${34 + (index % 2) * 12}%` }} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function TrainersSkeleton() {
  return (
    <SkeletonRegion name="marketing-trainers" label="Loading coaches">
      <PageHeaderSkeleton width={300} />
      <section className="section">
        <div className="container">
          <TrainerCardsSkeleton count={6} />
        </div>
      </section>
      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function TrainerDetailSkeleton() {
  return (
    <SkeletonRegion name="marketing-trainer-detail" label="Loading coach details">
      <PageHeaderSkeleton width={280} />
      <section className="section">
        <div className="container">
          <SkLine className="sk-line--sm" style={{ width: 112 }} />
          <div className="detail-layout" style={{ marginTop: 22 }}>
            <SkBlock className="sk-media sk-media--tall" style={{ minHeight: 420 }} />
            <div className="detail-panel">
              <SkStack gap={12}>
                <SkText lines={4} />
                <SkRow>
                  <SkPill width={80} />
                  <SkPill width={96} />
                  <SkPill width={68} />
                </SkRow>
              </SkStack>
            </div>
          </div>
          <div className="detail-sessions">
            <SkLine className="sk-line--lg" style={{ width: 190 }} />
            <ul className="plain-sessions" style={{ marginTop: 18 }}>
              {Array.from({ length: 4 }, (_, index) => (
                <li key={index}>
                  <SkLine className="sk-line--sm" style={{ width: 76 }} />
                  <SkLine style={{ width: `${32 + (index % 2) * 14}%` }} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function ScheduleSkeleton() {
  return (
    <SkeletonRegion name="marketing-schedule" label="Loading the training timetable">
      <PageHeaderSkeleton width={260} />
      <section className="section">
        <div className="container">
          <div className="schedule-toolbar">
            <SkField label="72px" />
            <SkField label="96px" />
            <SkLine className="sk-line--sm" style={{ width: 120 }} />
          </div>
          <div className="schedule-week" style={{ marginTop: 24 }}>
            {Array.from({ length: 4 }, (_, index) => (
              <section className="schedule-column" key={index}>
                <SkLine className="sk-line--sm" style={{ width: 92 }} />
                <SessionListSkeleton rows={3} />
              </section>
            ))}
          </div>
        </div>
      </section>
      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function PricingSkeleton() {
  return (
    <SkeletonRegion name="marketing-pricing" label="Loading membership pricing">
      <PageHeaderSkeleton width={280} />
      <section className="section">
        <div className="container">
          <SkStack gap={10}>
            <SkLine className="sk-line--xl" style={{ width: "min(360px, 76%)" }} />
            <SkLine style={{ width: "min(480px, 90%)" }} />
          </SkStack>
          <div className="pricing-picker__layout" style={{ marginTop: 26 }}>
            <div className="pricing-picker__plans">
              {Array.from({ length: 3 }, (_, index) => (
                <SkCard key={index}>
                  <SkRow justify="between">
                    <SkLine className="sk-line--lg" style={{ width: 130 }} />
                    <SkPill width={64} />
                  </SkRow>
                  <SkLine className="sk-line--xl" style={{ width: 118 }} />
                  <SkText lines={3} />
                </SkCard>
              ))}
            </div>
            <SkCard>
              <SkBlock className="sk-media sk-media--wide" />
              <SkText lines={3} />
              <SkButton width={190} />
            </SkCard>
          </div>
          <SkLine className="sk-line--sm" style={{ marginTop: 22, width: "min(520px, 92%)" }} />
        </div>
      </section>
      <section className="section section--surface">
        <div className="container">
          <SectionHeadingSkeleton width={300} />
          <div className="faq-list" style={{ marginTop: 24 }}>
            {Array.from({ length: 4 }, (_, index) => (
              <SkRow justify="between" key={index}>
                <SkLine style={{ width: `${52 + (index % 3) * 10}%` }} />
                <SkCircle size={20} />
              </SkRow>
            ))}
          </div>
        </div>
      </section>
      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function GallerySkeleton() {
  return (
    <SkeletonRegion name="marketing-gallery" label="Loading the gym gallery">
      <PageHeaderSkeleton width={260} />
      <section className="section">
        <div className="container">
          <ul className="gallery-grid">
            {Array.from({ length: 9 }, (_, index) => (
              <li key={index}>
                <SkBlock className="sk-media" style={{ height: index % 4 === 0 ? 320 : 240 }} />
              </li>
            ))}
          </ul>
        </div>
      </section>
      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function JoinSkeleton() {
  return (
    <SkeletonRegion name="marketing-join" label="Loading membership options">
      <PageHeaderSkeleton width={380} />
      <section className="section">
        <div className="container">
          <PriceCardsSkeleton />
        </div>
      </section>
      <section className="section join-enquiry">
        <div className="container">
          <div className="form-card">
            <SkLine className="sk-line--lg" style={{ width: 200 }} />
            <SkStack gap={18} className="sk-mt-20">
              <SkField />
              <SkField />
              <SkField />
              <SkBlock className="sk-input" style={{ height: 96 }} />
              <SkButton width={190} />
            </SkStack>
          </div>
        </div>
      </section>
    </SkeletonRegion>
  );
}

export function AboutSkeleton() {
  return (
    <SkeletonRegion name="marketing-about" label="Loading about the gym">
      <PageHeaderSkeleton width={360} />
      <section className="section">
        <div className="container">
          <div className="about-layout">
            <SkBlock className="sk-media sk-media--tall" style={{ minHeight: 360 }} />
            <SkStack gap={14}>
              <SkLine className="sk-line--sm" style={{ width: 148 }} />
              <SkLine className="sk-line--xl" style={{ width: "80%" }} />
              <SkText lines={5} />
              <SkButton width={150} />
            </SkStack>
          </div>
          <SkBlock className="sk-media sk-media--wide sk-mt-40" style={{ minHeight: 300 }} />
        </div>
      </section>
      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function ContactSkeleton() {
  return (
    <SkeletonRegion name="marketing-contact" label="Loading contact information">
      <PageHeaderSkeleton width={260} />
      <section className="section">
        <div className="container">
          <div className="contact-layout">
            <div className="contact-details">
              <SkLine className="sk-line--lg" style={{ width: 190 }} />
              <ul className="contact-list">
                {Array.from({ length: 4 }, (_, index) => (
                  <li key={index}>
                    <SkCircle size={20} />
                    <SkStack gap={6}>
                      <SkLine className="sk-line--sm" style={{ width: 64 }} />
                      <SkLine style={{ width: `${86 + (index % 2) * 30}px` }} />
                    </SkStack>
                  </li>
                ))}
              </ul>
            </div>
            <div className="form-card">
              <SkLine className="sk-line--lg" style={{ width: 180 }} />
              <SkStack gap={18} className="sk-mt-20">
                <SkField />
                <SkField />
                <SkField />
                <SkBlock className="sk-input" style={{ height: 110 }} />
                <SkButton width={180} />
              </SkStack>
            </div>
          </div>
        </div>
      </section>
      <CtaBandSkeleton />
    </SkeletonRegion>
  );
}

export function FaqSkeleton() {
  return (
    <SkeletonRegion name="marketing-faq" label="Loading frequently asked questions">
      <section className="section page-header">
        <div className="container page-header__inner">
          <SkLine className="sk-line--xl" style={{ width: "min(420px, 76%)" }} />
          <SkLine style={{ marginTop: 18, width: "min(500px, 90%)" }} />
        </div>
      </section>
      <section className="section section--surface">
        <div className="container">
          <SkStack gap={12}>
            <SkLine className="sk-line--xl" style={{ width: "min(380px, 78%)" }} />
            <SkLine style={{ width: "min(480px, 88%)" }} />
          </SkStack>
          <SkRow className="sk-mt-24">
            <SkBlock className="sk-input" style={{ maxWidth: 420, flex: 1 }} />
            <SkPill width={80} />
            <SkPill width={96} />
            <SkPill width={72} />
          </SkRow>
          <div className="faq-list sk-mt-24">
            {Array.from({ length: 6 }, (_, index) => (
              <SkRow justify="between" key={index}>
                <SkLine style={{ width: `${48 + (index % 4) * 9}%` }} />
                <SkCircle size={20} />
              </SkRow>
            ))}
          </div>
        </div>
      </section>
    </SkeletonRegion>
  );
}

export function LegalSkeleton({ name }: { name: "privacy" | "terms" }) {
  return (
    <SkeletonRegion name={`marketing-${name}`} label={`Loading ${name} information`}>
      <PageHeaderSkeleton width={300} />
      <section className="section">
        <div className="container" style={{ maxWidth: 860 }}>
          {Array.from({ length: 4 }, (_, sectionIndex) => (
            <div key={sectionIndex} style={{ marginBottom: 32 }}>
              <SkLine className="sk-line--lg" style={{ width: `${44 + (sectionIndex % 2) * 12}%` }} />
              <SkText lines={4} className="sk-mt-14" />
            </div>
          ))}
        </div>
      </section>
    </SkeletonRegion>
  );
}

export function NewsletterSkeleton({ mode }: { mode: "confirm" | "unsubscribe" }) {
  return (
    <SkeletonRegion name={`marketing-newsletter-${mode}`} label={`Loading newsletter ${mode}ation`}>
      <PageHeaderSkeleton width={340} />
      <section className="section">
        <div className="container">
          <SkCard style={{ maxWidth: 560 }}>
            <SkStack gap={12}>
              <SkLine className="sk-line--lg" style={{ width: 240 }} />
              <SkLine style={{ width: "92%" }} />
              <SkLine className="sk-line--sm" style={{ width: 180 }} />
            </SkStack>
            <SkRow className="sk-mt-20">
              <SkButton width={170} />
              <SkButton width={130} />
            </SkRow>
          </SkCard>
        </div>
      </section>
    </SkeletonRegion>
  );
}

export { PageHeaderSkeleton, SectionHeadingSkeleton, CtaBandSkeleton };
