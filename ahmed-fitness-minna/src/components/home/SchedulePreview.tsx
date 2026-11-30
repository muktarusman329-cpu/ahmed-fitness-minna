import Link from "next/link";
import type { GymConfig } from "@/config/schema";
import { formatClockTime, groupScheduleByDay } from "@/lib/format";

type SchedulePreviewProps = {
  schedule: GymConfig["schedule"];
  programs: GymConfig["programs"];
  trainers: GymConfig["trainers"];
};

export function SchedulePreview({ schedule, programs, trainers }: SchedulePreviewProps) {
  const groups = groupScheduleByDay(schedule)
    .filter((group) => group.slots.length > 0)
    .slice(0, 3);

  if (groups.length === 0) return null;

  const programBySlug = new Map(programs.map((program) => [program.slug, program]));
  const trainerBySlug = new Map(trainers.map((trainer) => [trainer.slug, trainer]));

  return (
    <div className="schedule-preview">
      {groups.map((group) => (
        <div key={group.day} className="schedule-day">
          <h3>{group.day}</h3>
          <ul>
            {group.slots.slice(0, 3).map((slot) => {
              const program = programBySlug.get(slot.programSlug);
              const trainer = trainerBySlug.get(slot.trainerSlug);
              if (!program) return null;
              return (
                <li key={slot.id} className="schedule-preview__item">
                  <time dateTime={slot.startTime}>{formatClockTime(slot.startTime)}</time>
                  <Link href={`/programs/${program.slug}`}>{program.title}</Link>
                  {trainer ? <span>{trainer.name}</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
