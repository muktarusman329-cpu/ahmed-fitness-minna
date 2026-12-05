import Link from "next/link";
import { SmartImage } from "@/components/media/SmartImage";
import { ClockIcon } from "@/components/ui/Icons";
import { Badge } from "@/components/ui/Badge";
import type { Program } from "@/config/schema";
import { formatDuration } from "@/lib/format";

export function ProgramCard({ program }: { program: Program }) {
  return (
    <article className="program-card">
      <Link
        href={`/programs/${program.slug}`}
        className="program-card__media"
        aria-label={`${program.title}: read about the program`}
      >
        <SmartImage
          src={program.image.src}
          alt={program.image.alt}
          width={program.image.width}
          height={program.image.height}
          sizes="(max-width: 640px) 92vw, (max-width: 1000px) 45vw, 360px"
        />
        <span className="program-card__media-glow" aria-hidden="true" />
      </Link>
      <div className="program-card__body">
        <div className="badge-row">
          <Badge>{program.level}</Badge>
          {program.womenOnly ? <Badge tone="accent">Women-only</Badge> : null}
          <Badge>
            <ClockIcon size={13} aria-hidden="true" />
            {formatDuration(program.durationMinutes)}
          </Badge>
        </div>
        <h3>
          <Link href={`/programs/${program.slug}`}>{program.title}</Link>
        </h3>
        <p>{program.description}</p>
      </div>
    </article>
  );
}
