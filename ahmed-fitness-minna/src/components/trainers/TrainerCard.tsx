import Link from "next/link";
import { SmartImage } from "@/components/media/SmartImage";
import { TiltCard } from "@/components/motion/TiltCard";
import type { Trainer } from "@/config/schema";

export function TrainerCard({
  trainer,
  showPhoto = true,
}: {
  trainer: Trainer;
  showPhoto?: boolean;
}) {
  return (
    <TiltCard
      as="article"
      maxTilt={2.5}
      className={`trainer-card${showPhoto ? "" : " trainer-card--text"}`}
    >
      {showPhoto ? (
        <Link
          href={`/trainers/${trainer.slug}`}
          className="trainer-card__media"
          aria-label={`${trainer.name}: read the coach profile`}
        >
          <SmartImage
            src={trainer.photo.src}
            alt={trainer.photo.alt}
            width={trainer.photo.width}
            height={trainer.photo.height}
            sizes="(max-width: 640px) 92vw, (max-width: 1000px) 45vw, 360px"
          />
        </Link>
      ) : null}
      <div className="trainer-card__body">
        <h3>
          <Link href={`/trainers/${trainer.slug}`}>{trainer.name}</Link>
        </h3>
        <p className="trainer-card__role">{trainer.role}</p>
        <ul className="tag-list" aria-label={`${trainer.name} specialties`}>
          {trainer.specialties.map((specialty) => (
            <li key={specialty}>{specialty}</li>
          ))}
        </ul>
      </div>
    </TiltCard>
  );
}
