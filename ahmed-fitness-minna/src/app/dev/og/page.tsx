import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getContent } from "@/server/content";

export const metadata: Metadata = {
  title: "Open Graph capture",
  robots: { index: false, follow: false },
};

type OgCapturePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstValue(value: string | string[] | undefined, fallback: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed.slice(0, 220) : fallback;
}

export default async function OgCapturePage({ searchParams }: OgCapturePageProps) {
  if (process.env.NODE_ENV === "production") notFound();

  const params = await searchParams;
  const content = await getContent();
  const title = firstValue(params.title, content.hero.headline);
  const subtitle = firstValue(params.subtitle, content.seo.description);
  const kind = firstValue(params.kind, "Gym website");
  const host = new URL(content.siteUrl).host;
  const siteLabel = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)
    ? "Free trials available"
    : host;

  return (
    <div className="og-stage">
      <div className="og-card" data-og-ready="true">
        <span className="og-card__orb og-card__orb--one" aria-hidden="true" />
        <span className="og-card__orb og-card__orb--two" aria-hidden="true" />

        <div className="og-card__top">
          <span className="og-card__brand">
            {content.brand.logo ? (
              <Image
                src={content.brand.logo.src}
                alt=""
                width={52}
                height={52}
                unoptimized
                priority
              />
            ) : null}
            {content.brand.name}
          </span>
          <span className="og-card__kind">{kind}</span>
        </div>

        <h1>{title}</h1>
        <p className="og-card__subtitle">{subtitle}</p>

        <div className="og-card__bottom">
          <span>{content.contact.address}</span>
          <span>{siteLabel}</span>
        </div>
      </div>
    </div>
  );
}
