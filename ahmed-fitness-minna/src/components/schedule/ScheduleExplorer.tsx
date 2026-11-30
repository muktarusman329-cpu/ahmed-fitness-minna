"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Program, ScheduleSlot, Trainer } from "@/config/schema";
import { dayNames } from "@/config/days";
import { Badge } from "@/components/ui/Badge";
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
  const tabRefs = useRef<Partial<Record<DayName, HTMLButtonElement | null>>>({});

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
  const selectedGroup = groups.find((group) => group.day === selectedDay);
  const hasFilters = typeFilter !== "all" || womenOnly;

  function resetFilters() {
    setTypeFilter("all");
    setWomenOnly(false);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % dayNames.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + dayNames.length) % dayNames.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = dayNames.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    const day = dayNames[nextIndex];
    setSelectedDay(day);
    requestAnimationFrame(() => tabRefs.current[day]?.focus());
  }

  return (
    <div className="schedule-explorer">
      <div className="schedule-toolbar">
        <div className="field field--inline">
          <label htmlFor={`${uid}-type`}>Class type</label>
          <select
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
          </select>
        </div>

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
          <button type="button" className="text-button" onClick={resetFilters}>
            Clear filters
          </button>
        ) : null}
      </div>

      {compact ? (
        <div className="schedule-compact">
          <div className="day-tabs" role="tablist" aria-label="Training day">
            {dayNames.map((day, index) => {
              const isSelected = day === selectedDay;
              return (
                <button
                  key={day}
                  ref={(node) => {
                    tabRefs.current[day] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`${uid}-tab-${day}`}
                  aria-selected={isSelected}
                  aria-controls={`${uid}-panel-${day}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setSelectedDay(day)}
                  onKeyDown={(event) => onTabKeyDown(event, index)}
                >
                  {day.slice(0, 3)}
                  <span className="sr-only">{day}</span>
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`${uid}-panel-${selectedDay}`}
            aria-labelledby={`${uid}-tab-${selectedDay}`}
            tabIndex={0}
            className="schedule-panel"
          >
            <h2>{selectedDay}</h2>
            {selectedGroup && selectedGroup.slots.length > 0 ? (
              <ul className="session-list">
                {selectedGroup.slots.map((slot) => {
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
                No sessions match on {selectedDay}.{" "}
                {hasFilters ? (
                  <button type="button" className="text-button" onClick={resetFilters}>
                    Clear filters
                  </button>
                ) : null}
              </p>
            )}
          </div>
        </div>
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
