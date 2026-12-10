export const AUTH_PERMISSIONS = [
  "members:read",
  "members:create",
  "members:update",
  "members:suspend",
  "members:private:read",
  "membership-plans:read",
  "membership-plans:write",
  "subscriptions:read",
  "subscriptions:manage",
  "payments:read",
  "trainers:read",
  "trainers:write",
  "staff:read",
  "staff:write",
  "assignments:manage",
  "audit:read",
  "leads:read",
  "settings:read",
  "settings:write",
  "attendance:verify",
] as const;

export type AuthPermission = (typeof AUTH_PERMISSIONS)[number];
