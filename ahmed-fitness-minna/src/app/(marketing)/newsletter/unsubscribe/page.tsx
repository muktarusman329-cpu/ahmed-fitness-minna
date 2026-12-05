import { NewsletterUnsubscribeForm } from "@/components/forms/NewsletterUnsubscribeForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { verifyNewsletterUnsubscribeToken } from "@/lib/newsletter";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata() {
  return {
    ...(await pageMetadata({
      title: "Newsletter unsubscribe",
      description: "Manage your gym newsletter subscription.",
      path: "/newsletter/unsubscribe",
      noIndex: true,
    })),
    referrer: "no-referrer" as const,
  };
}

type SearchParams = {
  email?: string | string[];
  token?: string | string[];
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function NewsletterUnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const email = first(params.email).trim().toLowerCase();
  const token = first(params.token).trim();
  const valid = Boolean(email && token && verifyNewsletterUnsubscribeToken(email, token));

  return (
    <>
      <PageHeader
        title="Newsletter unsubscribe"
        intro="Confirm that you no longer want gym updates."
      />
      <Section>
        {valid ? (
          <NewsletterUnsubscribeForm email={email} token={token} />
        ) : (
          <EmptyState
            title="This unsubscribe link is not valid"
            body="Ask the gym to remove your email, or use the link from your most recent newsletter."
          />
        )}
      </Section>
    </>
  );
}
