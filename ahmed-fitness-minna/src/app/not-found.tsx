import { ButtonLink } from "@/components/ui/ButtonLink";
import { Logo } from "@/components/ui/Logo";
import { getContent } from "@/server/content";

export const metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default async function NotFound() {
  const content = await getContent();

  return (
    <main id="main" className="status-page">
      <div className="container status-page__inner">
        <Logo brand={content.brand} surface="light" />
        <p className="status-code">404</p>
        <h1>Page not found.</h1>
        <p className="status-copy">
          That page does not exist. Check the address, or use one of the links below.
        </p>
        <div className="status-actions">
          <ButtonLink href="/">Back to the home page</ButtonLink>
          <ButtonLink href="/contact" variant="secondary">
            Contact the gym
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
