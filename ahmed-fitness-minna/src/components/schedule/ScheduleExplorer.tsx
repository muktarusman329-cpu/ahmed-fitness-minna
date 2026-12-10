"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import type { Program, ScheduleSlot, Trainer } from "@/config/schema";
import { dayNames } from "@/config/days";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { formatClockTime, formatDuration, groupScheduleByDay, uniqueClassTypes } from "@/lib/format";

type DayName = (typeof dayNames)[number];

type ScheduleExplorerProps = {
  schedule: ScheduleSlot[];
  programs: Program[];
  trainers: Trainer[];
};

function SessionCard({
  slot,
  program,
  trainer,
}: {
  slot: ScheduleSlot;
  program: Program;
  trainer?: Trainer;
}) {
  const womenOnly = slot.womenOnly || program.womenOnly;

  return (
    <li className="session-card">
      <div className="session-card__time">
        <time dateTime={slot.startTime}>{formatClockTime(slot.startTime)}</time>
        <span>{formatDuration(slot.durationMinutes)}</span>
      </div>
      <div className="session-card__body">
        <h3>
          <Link href={`/programs/${program.slug}`}>{program.title}</Link>
        </h3>
        <div className="badge-row">
          <Badge>{program.level}</Badge>
          {womenOnly ? <Badge tone="accent">Women-only</Badge> : null}
        </div>
        <p className="session-card__meta">
          {trainer ? (
            <>
              Coach <Link href={`/trainers/${trainer.slug}`}>{trainer.name}</Link>
            </>
          ) : (
            "Coach to be confirmed"
          )}
        </p>
        {slot.notes ? <p className="session-card__note">{slot.notes}</p> : null}
      </div>
    </li>
  );
}

export function ScheduleExplorer({ schedule, programs, trainers }: ScheduleExplorerProps) {
  const uid = useId();
  const [typeFilter, setTypeFilter] = useState("all");
  const [womenOnly, setWomenOnly] = useState(false);
  const [selectedDay, setSelectedDay] = useState<DayName>("Monday");
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const programBySlug = useMemo(
    () => new Map(programs.map((program) => [program.slug, program])),
    [programs],
  );
  const trainerBySlug = useMemo(
    () => new Map(trainers.map((trainer) => [trainer.slug, trainer])),
    [trainers],
  );
  const classOptions = useMemo(
    () =>
      uniqueClassTypes(schedule)
        .map((slug) => programBySlug.get(slug))
        .filter((program): program is Program => Boolean(program)),
    [schedule, programBySlug],
  );

  const filtered = useMemo(
    () =>
      schedule.filter((slot) => {
        const program = programBySlug.get(slot.programSlug);
        if (!program) return false;
        if (typeFilter !== "all" && slot.programSlug !== typeFilter) return false;
        if (womenOnly && !(slot.womenOnly || program.womenOnly)) return false;
        return true;
      }),
    [schedule, programBySlug, typeFilter, womenOnly],
  );

  const groups = useMemo(() => groupScheduleByDay(filtered), [filtered]);
  const hasFilters = typeFilter !== "all" || womenOnly;

  function resetFilters() {
    setTypeFilter("all");
    setWomenOnly(false);
  }

  const dayTabs: TabItem[] = dayNames.map((day) => {
    const group = groups.find((entry) => entry.day === day);
    const sessions = group?.slots ?? [];

    return {
      id: day,
      label: (
        <>
          {day.slice(0, 3)}
          <span className="sr-only">{day}</span>
        </>
      ),
      content: (
        <>
          <h2>{day}</h2>
          {sessions.length > 0 ? (
            <ul className="session-list">
              {sessions.map((slot) => {
                const program = programBySlug.get(slot.programSlug);
                if (!program) return null;
                return (
                  <SessionCard
                    key={slot.id}
                    slot={slot}
                    program={program}
                    trainer={trainerBySlug.get(slot.trainerSlug)}
                  />
                );
              })}
            </ul>
          ) : (
            <p className="empty-line">
              No sessions match on {day}.{" "}
              {hasFilters ? (
                <Button variant="link" type="button" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : null}
            </p>
          )}
        </>
      ),
    };
  });

  return (
    <div className="schedule-explorer">
      <div className="schedule-toolbar">
        <Field id={`${uid}-type`} label="Class type" className="field--inline">
          <Select
            id={`${uid}-type`}
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
          >
            <option value="all">All classes</option>
            {classOptions.map((program) => (
              <option key={program.slug} value={program.slug}>
                {program.title}
              </option>
            ))}
          </Select>
        </Field>

        <label className="check-field" htmlFor={`${uid}-women`}>
          <input
            id={`${uid}-women`}
            type="checkbox"
            checked={womenOnly}
            onChange={(event) => setWomenOnly(event.target.checked)}
          />
          <span>Women-only sessions</span>
        </label>

        <p className="schedule-count" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "session" : "sessions"}
        </p>

        {hasFilters ? (
          <Button variant="link" type="button" onClick={resetFilters}>
            Clear filters
          </Button>
        ) : null}
      </div>

      {compact ? (
        <Tabs
          className="schedule-compact"
          tabsClassName="day-tabs"
          panelClassName="schedule-panel"
          tabs={dayTabs}
          value={selectedDay}
          onChange={(id) => setSelectedDay(id as DayName)}
          ariaLabel="Training day"
          idPrefix={uid}
        />
      ) : (
        <div className="schedule-week">
          {groups.map((group) => (
            <section key={group.day} className="schedule-column" aria-labelledby={`${uid}-${group.day}`}>
              <h2 id={`${uid}-${group.day}`}>{group.day}</h2>
              {group.slots.length > 0 ? (
                <ul className="session-list">
                  {group.slots.map((slot) => {
                    const program = programBySlug.get(slot.programSlug);
                    if (!program) return null;
                    return (
                      <SessionCard
                        key={slot.id}
                        slot={slot}
                        program={program}
                        trainer={trainerBySlug.get(slot.trainerSlug)}
                      />
                    );
                  })}
                </ul>
              ) : (
                <p className="empty-line">No sessions match.</p>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
