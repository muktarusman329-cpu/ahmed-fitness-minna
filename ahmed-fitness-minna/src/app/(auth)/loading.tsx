export default function AuthLoading() {
  return (
    <div className="loading-page" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading the account form</span>
      <div className="container">
        <div className="skeleton skeleton--title" />
        <div className="skeleton skeleton--text" />
        <div className="skeleton skeleton--card" />
      </div>
    </div>
  );
}
