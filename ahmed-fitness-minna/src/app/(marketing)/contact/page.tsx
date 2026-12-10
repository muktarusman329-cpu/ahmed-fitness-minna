import { ClockIcon, MailIcon, MapPinIcon, MessageIcon, PhoneIcon } from "@/components/ui/Icons";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { CtaBand } from "@/components/ui/CtaBand";
import { EmptyState } from "@/components/ui/EmptyState";
import { LeadForm } from "@/components/forms/LeadForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { formatClockTime } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { toEnquiryOptions } from "@/lib/plans";
import { getWhatsAppHref } from "@/lib/site";
import { getContent } from "@/server/content";
import { getPublishedMembershipPlans } from "@/server/membership-service";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Contact",
    description: `Contact information for ${content.brand.name}.`,
    path: "/contact",
  });
}

export default async function ContactPage() {
  const [content, publishedPlans] = await Promise.all([
    getContent(),
    getPublishedMembershipPlans(),
  ]);
  const enquiryOptions = toEnquiryOptions(publishedPlans);
  const whatsappHref = getWhatsAppHref(
    content.contact.whatsappNumber,
    `Hi ${content.brand.shortName}.`,
  );
  const hasContactDetails = Boolean(
    content.contact.phone ||
      content.contact.email ||
      content.contact.address ||
      whatsappHref ||
      content.contact.mapsUrl ||
      content.hours.length,
  );

  return (
    <>
      <PageHeader title="Contact" intro="Contact information for LAMAR FITNESS." />
      <Section>
        {hasContactDetails || content.leadForm.enabled ? (
          <div className="contact-layout">
            {hasContactDetails ? (
              <div className="contact-details">
                <h2>Contact details</h2>
                <ul className="contact-list">
                  {content.contact.phone ? (
                    <li>
                      <PhoneIcon size="control" aria-hidden="true" />
                      <div>
                        <span>Phone</span>
                        <a href={`tel:${content.contact.phone.replace(/[^\d+]/g, "")}`}>
                          {content.contact.phone}
                        </a>
                      </div>
                    </li>
                  ) : null}
                  {whatsappHref ? (
                    <li>
                      <MessageIcon size="control" aria-hidden="true" />
                      <div>
                        <span>WhatsApp</span>
                        <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                          WhatsApp
                        </a>
                      </div>
                    </li>
                  ) : null}
                  {content.contact.email ? (
                    <li>
                      <MailIcon size="control" aria-hidden="true" />
                      <div>
                        <span>Email</span>
                        <a href={`mailto:${content.contact.email}`}>{content.contact.email}</a>
                      </div>
                    </li>
                  ) : null}
                  {content.contact.address ? (
                    <li>
                      <MapPinIcon size="control" aria-hidden="true" />
                      <div>
                        <span>Address</span>
                        <p>{content.contact.address}</p>
                      </div>
                    </li>
                  ) : null}
                  {content.hours.length > 0 ? (
                    <li>
                      <ClockIcon size="control" aria-hidden="true" />
                      <div>
                        <span>Opening hours</span>
                        <dl className="hours-list">
                          {content.hours.map((entry) => (
                            <div key={entry.day}>
                              <dt>{entry.day}</dt>
                              <dd>
                                {formatClockTime(entry.opens)} to {formatClockTime(entry.closes)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    </li>
                  ) : null}
                </ul>
                {content.contact.mapsUrl ? (
                  <ButtonLink href={content.contact.mapsUrl} variant="secondary" newTab>
                    <MapPinIcon size="control" aria-hidden="true" />
                    Directions
                  </ButtonLink>
                ) : null}
              </div>
            ) : null}

            {content.leadForm.enabled ? (
              <div className="form-card">
                <h2>Send an enquiry</h2>
                <LeadForm
                  compact
                  plans={enquiryOptions}
                  consent={content.leadForm.consent ?? ""}
                  successTitle={content.leadForm.successTitle ?? ""}
                  successBody={content.leadForm.successBody ?? ""}
                  alreadyBody={content.leadForm.alreadyBody ?? ""}
                  defaultInterest={enquiryOptions[0]?.slug ?? "general-enquiry"}
                />
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyState
            title="Contact details not published"
            body="Phone, email, address, opening hours and enquiry options have not been configured."
          />
        )}
      </Section>
      <CtaBand />
    </>
  );
}
