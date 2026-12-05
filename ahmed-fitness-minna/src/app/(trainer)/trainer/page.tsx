import Link from "next/link";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { RolePageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { getTrainerWorkspace } from "@/server/trainer-management";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

function formatSlot(start: string, end: string): string {
  const label = (value: string) => {
    const [hour, minute] = value.split(":").map(Number);
    const suffix = hour >= 12 ? "PM" : "AM";
    const displayHour = hour % 12 === 0 ? 12 : hour % 12;
    return `${displayHour}:${String(minute).padStart(2, "0")} ${suffix}`;
  };
  return `${label(start)} – ${label(end)}`;
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export default async function TrainerPage() {
  const actor = await requirePageRole("Trainer");
  const workspace = await getTrainerWorkspace(actor);
  const availability = [...(workspace.profile.availability ?? [])].sort(
    (left, right) => left.dayOfWeek - right.dayOfWeek || left.start.localeCompare(right.start),
  );
  const groupedAvailability = DAYS.map((day, index) => ({
    day,
    slots: availability.filter((slot) => slot.dayOfWeek === index),
  })).filter((entry) => entry.slots.length > 0);
  const firstName = actor.name.trim().split(/\s+/)[0] || "Coach";
  const profileTitle = workspace.profile.title?.trim();

  return (
    <>
      <RolePageHeading
        kicker="TRAINER WORKSPACE"
        title="Your coaching workspace"
        description="Your professional profile, weekly availability and the members assigned to your care."
      />
      <div className="trainer-workspace">
        <section className="trainer-hero" aria-labelledby="trainer-hero-title">
          <div className="trainer-hero__identity">
            <UserAvatar
              className="trainer-hero__portrait"
              name={actor.name}
              image={actor.image ?? workspace.profile.profilePhotoPath}
              altText={`${actor.name} profile photo`}
            />
            <div className="trainer-hero__copy">
              <p className="role-kicker">TRAINER PROFILE</p>
              <h2 id="trainer-hero-title">{profileTitle || actor.name}</h2>
              <p>
                {workspace.profile.bio?.trim() ||
                  (workspace.profile.configured
                    ? "Your professional profile is ready. Add more detail with an administrator."
                    : "Your professional profile has not been configured yet.")}
              </p>
              {workspace.profile.specialties?.length ? (
                <ul className="trainer-specialty-list" aria-label="Specialties">
                  {workspace.profile.specialties.map((specialty) => (
                    <li key={specialty}>{specialty}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
          <div className="trainer-hero__aside">
            <p className="trainer-hero__greeting">{firstName}, here is your day at a glance.</p>
            <Link className="trainer-hero__action" href="/trainer/members">
              View assigned members <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>

        <section className="trainer-stat-grid" aria-label="Workspace summary">
          <article className="trainer-stat">
            <span className="trainer-stat__icon" aria-hidden="true"><TrainerIcon name="members" /></span>
            <p>Assigned members</p>
            <strong>{workspace.assignedMembers.length.toLocaleString("en-NG")}</strong>
            <small>Active member assignments only</small>
          </article>
          <article className="trainer-stat">
            <span className="trainer-stat__icon" aria-hidden="true"><TrainerIcon name="clock" /></span>
            <p>Weekly availability</p>
            <strong>{availability.length.toLocaleString("en-NG")}</strong>
            <small>Recorded coaching windows</small>
          </article>
          <article className="trainer-stat">
            <span className="trainer-stat__icon" aria-hidden="true"><TrainerIcon name="spark" /></span>
            <p>Specialties</p>
            <strong>{workspace.profile.specialties?.length ?? 0}</strong>
            <small>Listed on your professional profile</small>
          </article>
        </section>

        {!workspace.profile.configured ? (
          <section className="trainer-notice" role="status">
            <span aria-hidden="true">i</span>
            <p>
              Your trainer profile is not configured yet. Ask an administrator to add your title,
              specialties and availability before members are assigned.
            </p>
          </section>
        ) : null}

        <div className="trainer-layout">
          <section className="trainer-panel trainer-panel--members" aria-labelledby="trainer-members-title">
            <div className="trainer-panel__heading">
              <div>
                <p className="role-kicker">MEMBERS IN YOUR CARE</p>
                <h2 id="trainer-members-title">Assigned members</h2>
              </div>
              {workspace.assignedMembers.length > 0 ? (
                <Link className="trainer-panel__link" href="/trainer/members">
                  View all <span aria-hidden="true">→</span>
                </Link>
              ) : null}
            </div>
            {workspace.assignedMembers.length ? (
              <ul className="trainer-member-list">
                {workspace.assignedMembers.slice(0, 5).map((member) => (
                  <li key={member.userId}>
                    <span className="trainer-member-list__avatar" aria-hidden="true">
                      {initials(member.fullName)}
                    </span>
                    <span className="trainer-member-list__copy">
                      <strong>{member.fullName}</strong>
                      <small>
                        {member.memberNumber || "Member number pending"} · Assigned {formatDate(member.assignedAt)}
                      </small>
                    </span>
                    <Link
                      className="trainer-member-list__link"
                      href={`/trainer/members/${encodeURIComponent(member.userId)}`}
                      aria-label={`View ${member.fullName}'s assigned profile`}
                    >
                      View <span aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="trainer-empty">
                <span className="trainer-empty__icon" aria-hidden="true"><TrainerIcon name="members" /></span>
                <h3>No members assigned yet</h3>
                <p>An administrator controls assignments. Members will appear here once assigned to you.</p>
              </div>
            )}
          </section>

          <section className="trainer-panel" aria-labelledby="trainer-availability-title">
            <div className="trainer-panel__heading">
              <div>
                <p className="role-kicker">COACHING HOURS</p>
                <h2 id="trainer-availability-title">Weekly availability</h2>
              </div>
            </div>
            {groupedAvailability.length ? (
              <div className="trainer-availability">
                {groupedAvailability.map((entry) => (
                  <div className="trainer-availability__day" key={entry.day}>
                    <strong>{entry.day}</strong>
                    <ul>
                      {entry.slots.map((slot, index) => (
                        <li key={`${entry.day}-${slot.start}-${index}`}>
                          {formatSlot(slot.start, slot.end)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <div className="trainer-empty trainer-empty--compact">
                <span className="trainer-empty__icon" aria-hidden="true"><TrainerIcon name="clock" /></span>
                <h3>No availability recorded</h3>
                <p>Ask an administrator to record your weekly coaching windows.</p>
              </div>
            )}
          </section>
        </div>

        <section className="trainer-panel" aria-labelledby="trainer-profile-details-title">
          <div className="trainer-panel__heading">
            <div>
              <p className="role-kicker">PROFESSIONAL DETAILS</p>
              <h2 id="trainer-profile-details-title">Profile information</h2>
            </div>
          </div>
          <dl className="trainer-details">
            <div>
              <dt>Professional title</dt>
              <dd>{profileTitle || "Not provided"}</dd>
            </div>
            <div>
              <dt>Contact phone</dt>
              <dd>{workspace.profile.phone?.trim() || "Not provided"}</dd>
            </div>
            <div>
              <dt>Specialties</dt>
              <dd>{workspace.profile.specialties?.length ? workspace.profile.specialties.join(", ") : "Not provided"}</dd>
            </div>
            <div>
              <dt>Qualifications</dt>
              <dd>{workspace.profile.qualifications?.length ? workspace.profile.qualifications.join(", ") : "Not provided"}</dd>
            </div>
          </dl>
        </section>
      </div>
    </>
  );
}

function TrainerIcon({ name }: { name: "members" | "clock" | "spark" }) {
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "members" ? (
        <><circle cx="9" cy="8" r="3.5" /><path d="M3 20a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5M18 20a5 5 0 0 0-2-4" /></>
      ) : name === "clock" ? (
        <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>
      ) : (
        <><path d="m12 3 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 8.3l5-.7Z" /></>
      )}
    </svg>
  );
}
