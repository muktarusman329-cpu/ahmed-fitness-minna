import { isDemoContentEnabled } from "@/server/demo-content";

export function DemoContentBanner() {
  if (!isDemoContentEnabled()) return null;

  return (
    <div className="demo-banner" role="note">
      <strong>DEMO CONTENT</strong>
      <span>
        Everything shown here is SAMPLE data for local review and must be replaced before launch.
      </span>
    </div>
  );
}
