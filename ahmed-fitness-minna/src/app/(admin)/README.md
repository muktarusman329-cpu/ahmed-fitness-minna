# Admin workspace

The `/admin` route is available to owners and administrators with verified
multi-factor authentication. Its overview reads only operational totals and
audit entries covered by the current actor's server-side permissions.

The `/admin/settings` website workspace is available to owners and
administrators granted `settings:read`; only actors with `settings:write` can
save. Read-only actors see the current values with editing disabled. It has an
overview plus dedicated general, branding, homepage, contact, social, SEO,
navigation, and legal settings pages. All pages use the same validated settings
API and `gymSettings` MongoDB collection with revision checks to prevent stale
saves.
Image paths are restricted to local paths under `public/`; assignments are
entered by an authorized administrator rather than inferred from filenames
and should be checked after saving.

The `/admin/members` directory requires `members:read`; private contact fields
and searching by email or phone require `members:private:read`. Member
invitations, profile changes, and account suspension each require their
specific permissions. Public signup and staff invitations create only Member
accounts.

The `/admin/trainers` page requires `trainers:read`; profile changes require
`trainers:write`. Member assignments require both `assignments:manage` and
`members:read`. Trainer access to an individual member is checked against an
active assignment on every server-side read.

The `/admin/staff` page requires `staff:read`. Permission changes require
`staff:write`; administrators can grant only permissions they themselves
hold, cannot change their own permissions, and cannot edit Owner permissions.
Only the Owner can invite staff accounts, and Owner provisioning remains
restricted to the secure bootstrap procedure.

Membership plan, subscription, and verified payment interfaces are active.
The owner supplies real plans and prices; no sample subscriptions or
transactions are fabricated. Attendance reading and verified check-in are
active for staff with `attendance:verify`. Trainers manage real training
plans, scheduled sessions, and member progress from the trainer workspace.
The Reception role has a separate `/reception` entrance desk with QR and
manual check-in backed by the server-side attendance service.
