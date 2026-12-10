"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { InlineActionPanel } from "@/components/admin/InlineActionPanel";
import { UserAvatar } from "@/components/ui/UserAvatar";
import type { AuthPermission } from "@/lib/auth-permissions";
import type { StaffDirectoryEntry } from "@/server/staff-management";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { TextInput } from "@/components/ui/TextInput";

type ManagedRole = "Administrator" | "Trainer" | "Reception";
type PermissionOptions = Record<ManagedRole, AuthPermission[]>;

const permissionLabels: Record<AuthPermission, string> = {
  "members:read": "View member records",
  "members:create": "Invite members",
  "members:update": "Edit member profiles",
  "members:suspend": "Suspend or reactivate members",
  "members:private:read": "View private member information",
  "membership-plans:read": "View membership plans",
  "membership-plans:write": "Manage membership plans",
  "subscriptions:read": "View subscriptions",
  "subscriptions:manage": "Suspend or cancel subscriptions",
  "payments:read": "View payment transactions",
  "trainers:read": "View trainer records",
  "trainers:write": "Manage trainer profiles",
  "staff:read": "View staff records",
  "staff:write": "Manage staff permissions",
  "assignments:manage": "Manage trainer assignments",
  "audit:read": "View audit activity",
  "leads:read": "View lead enquiries",
  "settings:read": "View business settings",
  "settings:write": "Manage business settings",
  "attendance:verify": "Verify attendance",
};

function isManagedRole(role: StaffDirectoryEntry["role"]): role is ManagedRole {
  return role !== "Owner";
}

/*
 * A fixed timezone keeps the server render and the browser render identical, the
 * same way the training and schedule screens already stamp their dates.
 */
const STAFF_STAMP_FORMATTER = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});

function formatStaffStamp(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : STAFF_STAMP_FORMATTER.format(date);
}

/**
 * One chip per account. "Pending invitation" and "verification pending" describe
 * the same blocked account, so the invitation state wins: it tells the Owner what
 * they can actually do about it.
 */
function staffStatusChip(entry: StaffDirectoryEntry): { label: string; tone: string } {
  if (entry.accountStatus === "suspended") return { label: "Suspended", tone: "suspended" };
  if (entry.accountStatus === "active") return { label: "Active", tone: "active" };
  if (entry.invitation?.status === "expired") {
    return { label: "Activation link expired", tone: "expired" };
  }
  if (entry.invitation) return { label: "Invitation pending", tone: "pending" };
  return { label: "Verification pending", tone: "unverified" };
}

function StaffAccessControls({ staff }: { staff: StaffDirectoryEntry }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [busy, setBusy] = useState<"invite" | "status" | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [confirmingSuspend, setConfirmingSuspend] = useState(false);
  const suspended = staff.accountStatus === "suspended";
  const invitation = staff.invitation;
  const canResend = !suspended && staff.accountStatus === "unverified";

  async function run(kind: "invite" | "status", request: () => Promise<Response>) {
    setBusy(kind);
    setMessage("");
    setFailed(false);
    try {
      const response = await request();
      const result: unknown = await response.json();
      const errorMessage =
        typeof result === "object" &&
        result !== null &&
        "message" in result &&
        typeof result.message === "string"
          ? result.message
          : "";
      if (!response.ok) throw new Error(errorMessage);
      setMessage(
        errorMessage ||
          (kind === "invite" ? "A new activation invitation has been sent." : "Account updated."),
      );
      showToast({
        title: kind === "invite" ? "Invitation sent" : "Staff account updated",
        description: errorMessage || undefined,
        variant: "success",
      });
      router.refresh();
    } catch (error) {
      const fallback =
        kind === "invite"
          ? "The invitation could not be sent. Try again shortly."
          : "The account status could not be changed.";
      const errorMessage = error instanceof Error ? error.message || fallback : fallback;
      setFailed(true);
      setMessage(errorMessage);
      showToast({
        title: kind === "invite" ? "Invitation could not be sent" : "Account could not be updated",
        description: errorMessage,
        variant: "error",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="people-staff-actions">
      <p className="people-hint">
        {invitation
          ? `Invitation ${
              invitation.status === "accepted"
                ? "accepted"
                : invitation.status === "expired"
                  ? "expired"
                  : `expires ${formatStaffStamp(invitation.expiresAt) || "shortly"}`
            } · sent ${formatStaffStamp(invitation.sentAt) || "recently"}`
          : "No activation invitation on record for this account."}
      </p>
      <p className="people-hint">
        Account created {formatStaffStamp(staff.createdAt) || "earlier"} · last recorded activity{" "}
        {formatStaffStamp(staff.lastActivityAt) || "none yet"}
      </p>
      <div className="people-staff-actions__buttons">
        {canResend ? (
          <Button
            variant="ghost"
            type="button"
            loading={busy === "invite"}
            disabled={busy !== null}
            onClick={() =>
              run("invite", () =>
                fetch(`/api/admin/staff/${encodeURIComponent(staff.userId)}/invitation`, {
                  method: "POST",
                }),
              )
            }
          >
            Resend invitation
          </Button>
        ) : null}
        <Button
          variant={suspended ? "primary" : "danger"}
          type="button"
          loading={busy === "status"}
          disabled={busy !== null}
          onClick={() => {
            if (!suspended && !confirmingSuspend) {
              setConfirmingSuspend(true);
              return;
            }
            setConfirmingSuspend(false);
            void run("status", () =>
              fetch(`/api/admin/staff/${encodeURIComponent(staff.userId)}/status`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: suspended ? "active" : "suspended" }),
              }),
            );
          }}
        >
          {suspended
            ? "Reactivate account"
            : confirmingSuspend
              ? "Confirm suspend"
              : "Suspend account"}
        </Button>
        {!suspended && confirmingSuspend ? (
          <Button
            variant="ghost"
            type="button"
            disabled={busy !== null}
            onClick={() => setConfirmingSuspend(false)}
          >
            Cancel
          </Button>
        ) : null}
      </div>
      {!suspended && confirmingSuspend ? (
        <Feedback tone="info">
          Suspending signs this person out immediately and stops them recording attendance.
        </Feedback>
      ) : null}
      {message ? (
        <Feedback tone={failed ? "error" : "info"}>
          {message}
        </Feedback>
      ) : null}
    </div>
  );
}

function StaffPermissionEditor({
  staff,
  allowedPermissions,
}: {
  staff: StaffDirectoryEntry;
  allowedPermissions: AuthPermission[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [selected, setSelected] = useState<AuthPermission[]>(
    staff.permissions.filter((permission) => allowedPermissions.includes(permission)),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  function toggle(permission: AuthPermission) {
    setSelected((current) =>
      current.includes(permission)
        ? current.filter((value) => value !== permission)
        : [...current, permission],
    );
  }

  async function savePermissions() {
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(`/api/admin/staff/${encodeURIComponent(staff.userId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissions: selected }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" &&
          result !== null &&
          "message" in result &&
          typeof result.message === "string"
            ? result.message
            : "Staff permissions could not be saved.";
        throw new Error(errorMessage);
      }
      setMessage("Permissions saved.");
      showToast({ title: "Staff permissions saved", variant: "success" });
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Staff permissions could not be saved.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Staff permissions could not be saved", description: message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (!allowedPermissions.length) {
    return <p className="people-hint">This role has no additional permissions to assign.</p>;
  }

  return (
    <fieldset className="people-permissions" disabled={busy}>
      <legend>Assigned permissions</legend>
      {allowedPermissions.map((permission) => (
        <label className="people-check" key={permission}>
          <input
            type="checkbox"
            checked={selected.includes(permission)}
            onChange={() => toggle(permission)}
          />
          <span>{permissionLabels[permission]}</span>
        </label>
      ))}
      <p className="people-hint">
        Existing permissions you are not allowed to grant will remain unchanged.
      </p>
      <Button type="button" onClick={savePermissions} loading={busy}>
        Save permissions
      </Button>
      {message ? (
        <Feedback tone={failed ? "error" : "info"}>
          {message}
        </Feedback>
      ) : null}
    </fieldset>
  );
}

export function StaffManagementPanel({
  staff,
  permissionOptions,
  canInvite,
  canManagePermissions,
  canManageAccounts,
}: {
  staff: StaffDirectoryEntry[];
  permissionOptions: PermissionOptions;
  canInvite: boolean;
  canManagePermissions: boolean;
  canManageAccounts: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteFailed, setInviteFailed] = useState(false);

  async function inviteStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setInviteBusy(true);
    setInviteMessage("");
    setInviteFailed(false);
    try {
      const response = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? ""),
          email: String(data.get("email") ?? ""),
          role: String(data.get("role") ?? ""),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" &&
          result !== null &&
          "message" in result &&
          typeof result.message === "string"
            ? result.message
            : "Staff invitation could not be sent.";
        throw new Error(errorMessage);
      }
      setInviteMessage("Staff invitation sent. They receive one email with an activation link.");
      showToast({ title: "Staff invitation sent", description: "They receive one email with an activation link.", variant: "success" });
      form.reset();
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Staff invitation could not be sent.";
      setInviteFailed(true);
      setInviteMessage(message);
      showToast({ title: "Staff invitation could not be sent", description: message, variant: "error" });
      // A delivery failure still leaves a real account behind, so the list has to
      // show it: that row is where the Owner resends from.
      router.refresh();
    } finally {
      setInviteBusy(false);
    }
  }

  return (
    <>
      {canInvite ? (
        <InlineActionPanel
          actionLabel="Invite staff"
          eyebrow="STAFF INVITATION"
          title="Invite a staff account"
          hint="Owner access cannot be assigned through this form. The invitation email carries one activation link, and no password is ever sent."
        >
          <form className="people-form people-form--compact" onSubmit={inviteStaff}>
            <Field id="staff-invite-name" label="Full name" required>
              <TextInput id="staff-invite-name" name="name" minLength={2} maxLength={80} required />
            </Field>
            <Field id="staff-invite-email" label="Email address" required>
              <TextInput id="staff-invite-email" name="email" type="email" maxLength={254} required />
            </Field>
            <Field id="staff-invite-role" label="Staff role" required>
              <Select id="staff-invite-role" name="role" required defaultValue="">
                <option value="" disabled>Choose a role</option>
                <option value="Administrator">Administrator / Manager</option>
                <option value="Trainer">Trainer</option>
                <option value="Reception">Reception</option>
              </Select>
            </Field>
            <Button type="submit" loading={inviteBusy}>Invite staff</Button>
            {inviteMessage ? (
              <Feedback tone={inviteFailed ? "error" : "info"}>
                {inviteMessage}
              </Feedback>
            ) : null}
          </form>
        </InlineActionPanel>
      ) : null}
      <section className="people-card">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">STAFF DIRECTORY</p>
            <h2>Staff accounts</h2>
          </div>
          <span className="people-count">{staff.length} shown</span>
        </div>
        {staff.length ? (
          <div className="people-staff-list">
            {staff.map((entry) => (
              <article className="people-staff-card" key={entry.userId}>
                <div className="people-staff-card__heading">
                  <div className="people-staff-card__identity">
                    <UserAvatar
                      className="people-staff-card__avatar"
                      name={entry.name}
                      image={entry.image}
                    />
                    <div>
                      <h3>{entry.name}</h3>
                      <p>{entry.email}</p>
                    </div>
                  </div>
                  <div className="people-staff-card__meta">
                    <span>{entry.role}</span>
                    <span className={`people-status people-status--${staffStatusChip(entry).tone}`}>
                      {staffStatusChip(entry).label}
                    </span>
                  </div>
                </div>
                {entry.role === "Owner" ? (
                  <p className="people-hint">Owner permissions are fixed and cannot be changed here.</p>
                ) : (
                  <>
                    {canManageAccounts ? <StaffAccessControls staff={entry} /> : null}
                    {!canManagePermissions ? (
                      <p className="people-hint">
                        Permission changes are not enabled for your account.
                      </p>
                    ) : isManagedRole(entry.role) ? (
                      <details className="people-assignment admin-edit-disclosure">
                        <summary>Manage permissions</summary>
                        <div className="people-assignment__content">
                          <StaffPermissionEditor
                            staff={entry}
                            allowedPermissions={permissionOptions[entry.role]}
                          />
                        </div>
                      </details>
                    ) : null}
                  </>
                )}
              </article>
            ))}
          </div>
        ) : (
          <EmptyState size="compact" variant="inset" headingLevel={3} title="No staff accounts are available." />
        )}
      </section>
    </>
  );
}
