import type { ReactNode } from "react";
import { Analytics } from "@/components/Analytics";
import { DemoContentBanner } from "@/components/layout/DemoContentBanner";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SkipLink } from "@/components/layout/SkipLink";
import "../homepage.css";
import "../pricing.css";
import { BackToTop } from "@/components/motion/BackToTop";
import { SiteEffects } from "@/components/motion/SiteEffects";
import { getWhatsAppHref } from "@/lib/site";
import { getContent } from "@/server/content";

export default async function MarketingLayout({ children }: { children: ReactNode }) {
  const content = await getContent();
  const whatsappHref = getWhatsAppHref(
    content.contact.whatsappNumber,
    `Hi ${content.brand.shortName}, I have a question about the gym.`,
  );

  return (
    <>
      <SkipLink />
      <SiteHeader
        brand={content.brand}
        navigation={content.navigation}
        whatsappHref={whatsappHref}
        showJoin={content.leadForm.enabled}
      />
      <main id="main" tabIndex={-1}>
        <DemoContentBanner />
        {children}
      </main>
      <SiteFooter />
      <BackToTop />
      <SiteEffects />
      <Analytics />
    </>
  );
}
