import Link from "next/link";
import { notFound } from "next/navigation";
import { HydrationMarker } from "@/app/skeleton-preview/hydration-marker";

export type PreviewLink = { href: string; label: string };

export function PreviewLinks({
  title,
  description,
  groups,
}: {
  title: string;
  description: string;
  groups: { title: string; links: PreviewLink[] }[];
}) {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main style={{ padding: 32, fontFamily: "system-ui, sans-serif", maxWidth: 1100, margin: "0 auto" }}>
      <HydrationMarker />
      <h1>{title}</h1>
      <p>{description}</p>
      {groups.map((group) => (
        <section key={group.title} style={{ marginTop: 28 }}>
          <h2>{group.title}</h2>
          <ul style={{ display: "flex", flexWrap: "wrap", gap: 8, listStyle: "none", padding: 0 }}>
            {group.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  data-preview-route={link.href}
                  style={{
                    display: "inline-block",
                    padding: "8px 12px",
                    border: "1px solid #ccc",
                    borderRadius: 6,
                    textDecoration: "none",
                  }}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
