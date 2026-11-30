import { cache } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { pageMetadata } from "@/lib/metadata";
import { getPhotoCredits, type PhotoCredit } from "@/server/photo-credits";

const loadCredits = cache(getPhotoCredits);

export async function generateMetadata() {
  return pageMetadata({
    title: "Photo credits",
    description: "Sources, photographers and licences for the demo photography on this site.",
    path: "/credits",
    noIndex: true,
  });
}

const providerHome: Record<PhotoCredit["provider"], string | null> = {
  pexels: "https://www.pexels.com/",
  pixabay: "https://pixabay.com/",
  openverse: "https://openverse.org/",
  manual: null,
};

const providerLabel: Record<PhotoCredit["provider"], string> = {
  pexels: "Pexels",
  pixabay: "Pixabay",
  openverse: "Openverse",
  manual: "Manual source",
};

function slotLabel(slot: string): string {
  return slot.replace(/-/g, " ");
}

export default async function CreditsPage() {
  const credits = await loadCredits();

  if (!credits) {
    return (
      <>
        <PageHeader
          title="Photo credits"
          intro="Sources, photographers and licences for the photography used on this site."
        />
        <Section>
          <EmptyState
            title="No third-party photography"
            body="This site uses generated placeholder images, so there are no stock photo credits to show."
          />
        </Section>
      </>
    );
  }

  const providers = [...new Set(credits.images.map((image) => image.provider))];
  const licences = [...new Map(credits.images.map((image) => [image.licenseUrl, image])).values()];

  return (
    <>
      <PageHeader
        title="Photo credits"
        intro="Demo photography used on this sample site, with the photographer and licence for each image."
      />

      <Section>
        <div className="prose">
          <p>
            Photos provided by{" "}
            {providers.map((provider, index) => {
              const home = providerHome[provider];
              return (
                <span key={provider}>
                  {index > 0 ? " and " : ""}
                  {home ? (
                    <a
                      className="text-link"
                      href={home}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {providerLabel[provider]}
                    </a>
                  ) : (
                    providerLabel[provider]
                  )}
                </span>
              );
            })}
            . All files are downloaded and self-hosted here; nothing is hotlinked. Each image keeps
            its own creator, source page and licence, shown below.
          </p>
          <p>
            Images are used under the licence shown against each item. Portrait photos on the
            testimonials are illustrative stock images, not real members, and their names and quotes
            are sample content.
          </p>
          {licences.length > 0 ? (
            <ul className="credits-licences">
              {licences.map((image) => (
                <li key={image.licenseUrl}>
                  <a
                    className="text-link"
                    href={image.licenseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {image.licenseName}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {providers.map((provider) => (
          <div className="credits-provider" key={provider}>
            <h2>{providerLabel[provider]}</h2>
            <ul className="credits-list">
              {credits.images
                .filter((image) => image.provider === provider)
                .map((image) => (
                  <li key={image.id} className="credits-item">
                    <p className="credits-item__slot">
                      {slotLabel(image.slot)} — <span>{image.id}</span>
                    </p>
                    <p>{image.alt}</p>
                    <p className="credits-item__meta">
                      Photo by{" "}
                      {image.photographerUrl ? (
                        <a
                          className="text-link"
                          href={image.photographerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {image.photographer}
                        </a>
                      ) : (
                        image.photographer || "creator not recorded"
                      )}{" "}
                      on{" "}
                      <a
                        className="text-link"
                        href={image.sourcePageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {image.sourceName || providerLabel[provider]}
                      </a>
                      .{" "}
                      <a
                        className="text-link"
                        href={image.licenseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {image.licenseName}
                      </a>
                      .
                    </p>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </Section>
    </>
  );
}
