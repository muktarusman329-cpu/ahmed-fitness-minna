import { NewsletterConfirmForm } from "@/components/forms/NewsletterConfirmForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { NEWSLETTER_CONFIRM_TOKEN_PATTERN } from "@/lib/newsletter";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata() {
  return {
    ...(await pageMetadata({
      title: "Newsletter confirmation",
      description: "Confirm your gym newsletter subscription.",
      path: "/newsletter/confirm",
      noIndex: true,
    })),
    referrer: "no-referrer" as const,
  };
}

type SearchParams = {
  token?: string | string[];
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function NewsletterConfirmPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const token = first(params.token).trim();
  const valid = NEWSLETTER_CONFIRM_TOKEN_PATTERN.test(token);

  return (
    <>
      <PageHeader
        title="Confirm your subscription"
        intro="One click and occasional gym updates are on the way."
      />
      <Section>
        {valid ? (
          <NewsletterConfirmForm token={token} />
        ) : (
          <EmptyState
            title="This confirmation link is not valid"
            body="Request a new subscription from the website footer and use the link in the newest email."
          />
        )}
      </Section>
    </>
  );
}
