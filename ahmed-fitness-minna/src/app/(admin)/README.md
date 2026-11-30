# Admin routes (reserved)

Phase C adds the staff dashboard under this route group, for example `/admin`,
`/admin/leads` and `/admin/content`. It is empty in Phase A on purpose.

No admin UI or credentials are shipped yet. The only server-side admin surface
today is `GET /api/leads/export`, which is disabled unless `ADMIN_EXPORT_TOKEN`
is at least 16 characters.
