import { PreviewLinks } from "@/app/skeleton-preview/preview-links";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Loading skeleton preview",
  robots: { index: false, follow: false },
};

export default function SkeletonPreviewPage() {
  return (
    <PreviewLinks
      title="Loading skeleton preview"
      description="Development-only harness. This page lives outside the route groups, so its links exercise the root loading fallback."
      groups={[
        {
          title: "Root fallback",
          links: [{ href: "/dashboard", label: "Dashboard dispatcher" }],
        },
      ]}
    />
  );
}
