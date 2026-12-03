export default function AdminMemberProfileLoading() {
  return (
    <div className="loading-page" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading the member profile</span>
      <div className="container">
        <div className="skeleton skeleton--title" />
        <div className="skeleton skeleton--text" />
        <div className="skeleton-grid">
          <div className="skeleton skeleton--card" />
          <div className="skeleton skeleton--card" />
        </div>
      </div>
    </div>
  );
}
