export default function WebsiteSettingsLoading() {
  return (
    <main className="cms-settings-loading" role="status" aria-live="polite">
      <span className="cms-settings-loading__mark" aria-hidden="true" />
      <p>Loading website settings…</p>
    </main>
  );
}
