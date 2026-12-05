"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { UserAvatar } from "@/components/ui/UserAvatar";
import type { AuthPermission } from "@/lib/auth-permissions";
import type { StaffDirectoryEntry } from "@/server/staff-management";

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

function StaffPermissionEditor({
  staff,
  allowedPermissions,
}: {
  staff: StaffDirectoryEntry;
  allowedPermissions: AuthPermission[];
}) {
  const router = useRouter();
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
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Staff permissions could not be saved.");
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
      <button className="settings-secondary" type="button" onClick={savePermissions}>
        {busy ? "Saving…" : "Save permissions"}
      </button>
      {message ? (
        <p className={failed ? "people-hint settings-feedback--error" : "people-hint"} role={failed ? "alert" : "status"}>
          {message}
        </p>
      ) : null}
    </fieldset>
  );
}

export function StaffManagementPanel({
  staff,
  permissionOptions,
  canInvite,
  canManagePermissions,
}: {
  staff: StaffDirectoryEntry[];
  permissionOptions: PermissionOptions;
  canInvite: boolean;
  canManagePermissions: boolean;
}) {
  const router = useRouter();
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
      setInviteMessage("Staff invitation sent. They must verify their email before signing in.");
      form.reset();
      router.refresh();
    } catch (error) {
      setInviteFailed(true);
      setInviteMessage(error instanceof Error ? error.message : "Staff invitation could not be sent.");
    } finally {
      setInviteBusy(false);
    }
  }

  return (
    <>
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
                    <span className={`people-status people-status--${entry.accountStatus}`}>
                      {entry.accountStatus === "unverified"
                        ? "Verification pending"
                        : entry.accountStatus === "suspended"
                          ? "Suspended"
                          : "Active"}
                    </span>
                  </div>
                </div>
                {entry.role === "Owner" ? (
                  <p className="people-hint">Owner permissions are fixed and cannot be changed here.</p>
                ) : !canManagePermissions ? (
                  <p className="people-hint">Permission changes are not enabled for your account.</p>
                ) : isManagedRole(entry.role) ? (
                  <StaffPermissionEditor
                    staff={entry}
                    allowedPermissions={permissionOptions[entry.role]}
                  />
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <p className="people-empty">No staff accounts are available.</p>
        )}
      </section>

      {canInvite ? (
        <section className="people-card" aria-labelledby="invite-staff-title">
          <p className="dashboard-empty__index">STAFF INVITATION</p>
          <h2 id="invite-staff-title">Invite a staff account</h2>
          <p>Owner access cannot be assigned through this form.</p>
          <form className="people-form people-form--compact" onSubmit={inviteStaff}>
            <label className="people-field">
              <span>Full name</span>
              <input className="auth-input" name="name" minLength={2} maxLength={80} required />
            </label>
            <label className="people-field">
              <span>Email address</span>
              <input className="auth-input" name="email" type="email" maxLength={254} required />
            </label>
            <label className="people-field">
              <span>Staff role</span>
              <select className="auth-input" name="role" required defaultValue="">
                <option value="" disabled>Choose a role</option>
                <option value="Administrator">Administrator / Manager</option>
                <option value="Trainer">Trainer</option>
                <option value="Reception">Reception</option>
              </select>
            </label>
            <button className="settings-save" type="submit" disabled={inviteBusy}>
              {inviteBusy ? "Sending invitation…" : "Invite staff"}
            </button>
            {inviteMessage ? (
              <p className={inviteFailed ? "settings-feedback settings-feedback--error" : "settings-feedback"} role="status">
                {inviteMessage}
              </p>
            ) : null}
          </form>
        </section>
      ) : null}
    </>
  );
}
