import { FeatureIcon } from "@/components/ui/FeatureIcon";
import { Reveal } from "@/components/motion/Reveal";
import type { Feature } from "@/config/schema";

export function FeatureGrid({ features }: { features: Feature[] }) {
  if (features.length === 0) return null;

  return (
    <ul className="feature-grid">
      {features.map((feature, index) => (
        <Reveal
          as="li"
          key={feature.title}
          className="feature-card"
          delay={Math.min(index * 60, 240)}
        >
          <span className="feature-card__index" aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="feature-card__icon">
            <FeatureIcon name={feature.icon} />
          </span>
          <h3>{feature.title}</h3>
          <p>{feature.description}</p>
        </Reveal>
      ))}
    </ul>
  );
}
