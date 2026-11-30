import type { LegalPage } from "@/config/schema";

export function LegalArticle({ page }: { page: LegalPage }) {
  return (
    <article className="legal">
      {page.sections.map((section) => (
        <section key={section.title} className="legal__section">
          <h2>{section.title}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          {section.bullets && section.bullets.length > 0 ? (
            <ul>
              {section.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </article>
  );
}
