export default function WebsiteSettingsLoading() {
  return (
    <main className="website-settings-loading" role="status" aria-live="polite">
      <span className="website-settings-loading__mark" aria-hidden="true" />
      <p>Loading website settings…</p>
    </main>
  );
}
