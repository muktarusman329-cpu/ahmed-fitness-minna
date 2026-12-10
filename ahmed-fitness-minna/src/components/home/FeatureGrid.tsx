import type { Feature } from "@/config/schema";

export function FeatureGrid({ features }: { features: Feature[] }) {
  if (features.length === 0) return null;

  return (
    <ul className="feature-accordion">
      {features.map((feature, index) => (
        <li key={feature.title}>
          <details className="feature-accordion__item" open={index === 0}>
            <summary>
              <span className="feature-accordion__marker" aria-hidden="true" />
              <span className="feature-accordion__title">{feature.title}</span>
              <span className="feature-accordion__toggle" aria-hidden="true" />
            </summary>
            <p className="feature-accordion__text">{feature.description}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}
