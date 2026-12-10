import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@/components/ui/Icons";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { RolePageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";

type RouteContext = { params: Promise<{ userId: string }> };

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "long",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

function accountStatusLabel(status: "active" | "suspended" | "unverified"): string {
  return status === "active" ? "Active" : status === "suspended" ? "Suspended" : "Verification pending";
}

function membershipStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    none: "No membership",
    pending: "Payment pending",
    active: "Active",
    expired: "Expired",
    suspended: "Suspended",
    cancelled: "Cancelled",
    failed: "Payment failed",
  };
  return labels[status] ?? "Recorded";
}

function accountStatusTone(status: "active" | "suspended" | "unverified"): BadgeTone {
  if (status === "suspended") return "suspended";
  if (status === "unverified") return "pending";
  return "active";
}

function membershipStatusTone(status: string): BadgeTone {
  if (status === "active") return "active";
  if (status === "pending") return "pending";
  if (status === "expired") return "expired";
  if (status === "suspended") return "suspended";
  return "neutral";
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export default async function AssignedMemberPage({ params }: RouteContext) {
  const actor = await requirePageRole("Trainer");
  const { userId } = await params;
  const member = await getMemberProfileForActor(actor, userId);
  if (!member) notFound();

  return (
    <>
      <RolePageHeading
        kicker="TRAINER WORKSPACE"
        title={member.fullName}
        description="Assigned member information available to your trainer permissions."
      />
      <div className="trainer-member-page">
        <p className="trainer-members-page__back">
          <Link href="/trainer/members">
            <span aria-hidden="true"><ArrowLeftIcon size="micro" /></span> Back to assigned members
          </Link>
        </p>

        <section className="trainer-member-profile" aria-labelledby="assigned-member-title">
          <span className="trainer-member-profile__portrait">
            {member.profilePhotoPath ? (
              member.profilePhotoPath.startsWith("/api/") ? (
                // Private view routes authenticate with the session cookie,
                // which the Next image optimizer cannot forward.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={member.profilePhotoPath}
                  alt={`${member.fullName} profile photo`}
                  width={360}
                  height={360}
                />
              ) : (
                <Image
                  src={member.profilePhotoPath}
                  alt={`${member.fullName} profile photo`}
                  width={360}
                  height={360}
                />
              )
            ) : (
              <span aria-hidden="true">{initials(member.fullName)}</span>
            )}
          </span>
          <div className="trainer-member-profile__copy">
            <p className="role-kicker">ASSIGNED TO YOU</p>
            <h2 id="assigned-member-title">{member.fullName}</h2>
            <p>{member.memberNumber ?? "Member number pending"}</p>
            <div className="trainer-member-profile__badges">
              <Badge tone={accountStatusTone(member.accountStatus)}>
                {accountStatusLabel(member.accountStatus)}
              </Badge>
              <Badge tone={membershipStatusTone(member.membershipStatus)}>
                Membership: {membershipStatusLabel(member.membershipStatus)}
              </Badge>
            </div>
          </div>
        </section>

        <div className="trainer-member-page__grid">
          <section className="trainer-panel" aria-labelledby="assigned-member-details-title">
            <div className="trainer-panel__heading">
              <div>
                <p className="role-kicker">MEMBER RECORD</p>
                <h2 id="assigned-member-details-title">Profile details</h2>
              </div>
            </div>
            <dl className="trainer-details trainer-details--member">
              <div><dt>Member number</dt><dd>{member.memberNumber ?? "Pending"}</dd></div>
              <div><dt>Registered</dt><dd>{formatDate(member.registeredAt)}</dd></div>
              <div><dt>Account status</dt><dd>{accountStatusLabel(member.accountStatus)}</dd></div>
              <div><dt>Membership status</dt><dd>{membershipStatusLabel(member.membershipStatus)}</dd></div>
              {member.email ? <div><dt>Email</dt><dd>{member.email}</dd></div> : null}
              {member.phone ? <div><dt>Phone</dt><dd>{member.phone}</dd></div> : null}
              {member.dateOfBirth ? <div><dt>Date of birth</dt><dd>{member.dateOfBirth}</dd></div> : null}
              {member.address ? <div><dt>Address</dt><dd>{member.address}</dd></div> : null}
            </dl>
          </section>

          <section className="trainer-panel" aria-labelledby="assigned-member-contact-title">
            <div className="trainer-panel__heading">
              <div>
                <p className="role-kicker">SAFETY CONTACT</p>
                <h2 id="assigned-member-contact-title">Emergency contact</h2>
              </div>
            </div>
            {member.emergencyContact &&
            (member.emergencyContact.name || member.emergencyContact.phone) ? (
              <dl className="trainer-details trainer-details--member">
                <div><dt>Name</dt><dd>{member.emergencyContact.name || "Not provided"}</dd></div>
                <div><dt>Relationship</dt><dd>{member.emergencyContact.relationship || "Not provided"}</dd></div>
                <div><dt>Phone</dt><dd>{member.emergencyContact.phone || "Not provided"}</dd></div>
              </dl>
            ) : (
              <EmptyState
                size="compact"
                headingLevel={3}
                title="No emergency contact shared"
                body="This member has not recorded emergency contact details visible to your permissions."
              />
            )}
            <p className="trainer-member-page__privacy">
              Financial records, payment references and private member details are not available in the
              trainer workspace.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
