import {
  ClockIcon,
  MailIcon,
  MapPinIcon,
  MessageIcon,
  PhoneIcon,
} from "@/components/ui/Icons";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { CtaBand } from "@/components/ui/CtaBand";
import { LeadForm } from "@/components/forms/LeadForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { formatClockTime } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { getWhatsAppHref } from "@/lib/site";
import { getContent } from "@/server/content";

export async function generateMetadata() {
  const content = await getContent();
  return pageMetadata({
    title: "Contact",
    description: `Phone, WhatsApp, email and address for ${content.brand.name}. Send a message or ask about a free trial.`,
    path: "/contact",
    ogImage: "/og/contact.png",
  });
}

export default async function ContactPage() {
  const content = await getContent();
  const whatsappHref = getWhatsAppHref(
    content.contact.whatsappNumber,
    `Hi ${content.brand.shortName}, I have a question about the gym.`,
  );

  return (
    <>
      <PageHeader
        title="Contact"
        intro="Call, message or send the form. A real person from the gym will get back to you."
      />

      <Section>
        <div className="contact-layout">
          <div className="contact-details">
            <h2>Talk to the gym</h2>
            <ul className="contact-list">
              <li>
                <PhoneIcon size={18} aria-hidden="true" />
                <div>
                  <span>Phone</span>
                  <a href={`tel:${content.contact.phone.replace(/[^\d+]/g, "")}`}>
                    {content.contact.phone}
                  </a>
                </div>
              </li>
              {whatsappHref ? (
                <li>
                  <MessageIcon size={18} aria-hidden="true" />
                  <div>
                    <span>WhatsApp</span>
                    <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                      Message us on WhatsApp
                    </a>
                  </div>
                </li>
              ) : null}
              {content.contact.email ? (
                <li>
                  <MailIcon size={18} aria-hidden="true" />
                  <div>
                    <span>Email</span>
                    <a href={`mailto:${content.contact.email}`}>{content.contact.email}</a>
                  </div>
                </li>
              ) : null}
              <li>
                <MapPinIcon size={18} aria-hidden="true" />
                <div>
                  <span>Address</span>
                  <p>{content.contact.address}</p>
                </div>
              </li>
              <li>
                <ClockIcon size={18} aria-hidden="true" />
                <div>
                  <span>Opening hours</span>
                  {content.hours.length > 0 ? (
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
                  ) : (
                    <p>Contact us for current opening hours.</p>
                  )}
                </div>
              </li>
            </ul>

            {content.contact.mapsUrl ? (
              <ButtonLink href={content.contact.mapsUrl} variant="secondary" newTab>
                <MapPinIcon size={17} aria-hidden="true" />
                Get directions
              </ButtonLink>
            ) : null}
          </div>

          <div className="form-card">
            <h2>Send a message</h2>
            <p>
              Tell us what you need and the gym will reply. This form sends a request; it does not
              take a payment.
            </p>
            <LeadForm
              compact
              plans={content.plans.map((plan) => ({ slug: plan.slug, name: plan.name }))}
              freeTrialLabel={content.leadForm.freeTrialLabel}
              consent={content.leadForm.consent}
              successTitle={content.leadForm.successTitle}
              successBody={content.leadForm.successBody}
              alreadyBody={content.leadForm.alreadyBody}
              defaultInterest="free-trial"
            />
          </div>
        </div>
      </Section>

      <CtaBand content={content} />
    </>
  );
}
