import Link from "next/link";
import { NewsletterForm } from "@/components/forms/NewsletterForm";
import { ClockIcon, MailIcon, MapPinIcon, MessageIcon, PhoneIcon } from "@/components/ui/Icons";
import { Logo } from "@/components/ui/Logo";
import { formatClockTime } from "@/lib/format";
import { getWhatsAppHref } from "@/lib/site";
import { getContent } from "@/server/content";

export async function SiteFooter() {
  const content = await getContent();
  const whatsappHref = getWhatsAppHref(
    content.contact.whatsappNumber,
    `Hi ${content.brand.shortName}, I have a question about the gym.`,
  );
  const year = new Date().getFullYear();
  const hasContact = Boolean(
    content.contact.address ||
      content.contact.phone ||
      content.contact.email ||
      whatsappHref,
  );
  const legalLinks = [
    content.legal.privacy ? { label: "Privacy", href: "/privacy" } : null,
    content.legal.terms ? { label: "Terms", href: "/terms" } : null,
  ].filter((link) => link !== null);

  return (
    <footer className="site-footer">
      <div className="container">
        <hr className="footer-divider" />
        <div className="footer-grid">
          <div className="footer-brand-column">
            <Logo brand={content.brand} className="footer-logo" />
            <h2 className="footer-brand-heading">{content.brand.name}</h2>
            <p className="footer-brand-text">{content.brand.tagline}</p>

            {content.socials.length > 0 ? (
              <ul className="social-list footer-social" aria-label="Social links">
                {content.socials.map((social) => (
                  <li key={social.href}>
                    <a
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="social-link"
                    >
                      {social.label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {content.navigation.length > 0 ? (
            <div className="footer-column">
              <h2 className="footer-heading">Explore</h2>
              <ul className="footer-links">
                {content.navigation.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {hasContact ? (
            <div className="footer-column">
              <h2 className="footer-heading">Contact</h2>
              <address className="footer-contact">
                {content.contact.address ? (
                  <p>
                    <MapPinIcon size={14} aria-hidden="true" />
                    <span>{content.contact.address}</span>
                  </p>
                ) : null}
                {content.contact.phone ? (
                  <p>
                    <PhoneIcon size={14} aria-hidden="true" />
                    <a href={`tel:${content.contact.phone.replace(/[^\d+]/g, "")}`}>
                      {content.contact.phone}
                    </a>
                  </p>
                ) : null}
                {content.contact.email ? (
                <p>
                  <MailIcon size={14} aria-hidden="true" />
                  <a href={`mailto:${content.contact.email}`}>
                    {content.contact.email}
                  </a>
                </p>
                ) : null}
                {whatsappHref ? (
                  <p>
                    <MessageIcon size={14} aria-hidden="true" />
                    <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                      WhatsApp
                    </a>
                  </p>
                ) : null}
              </address>
            </div>
          ) : null}

          {content.hours.length > 0 || legalLinks.length > 0 ? (
            <div className="footer-column">
              {content.hours.length > 0 ? (
                <>
                  <h2 className="footer-heading">Opening hours</h2>
                  <dl className="footer-hours">
                    {content.hours.map((entry) => (
                      <div key={entry.day}>
                        <dt>{entry.day}</dt>
                        <dd>
                          <ClockIcon size={12} aria-hidden="true" />
                          {formatClockTime(entry.opens)} to {formatClockTime(entry.closes)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </>
              ) : null}
              {legalLinks.length > 0 ? (
                <ul className="footer-links footer-links--legal">
                  {legalLinks.map((item) => (
                    <li key={item.href}>
                      <Link href={item.href}>{item.label}</Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="footer-newsletter">
          <NewsletterForm />
        </div>

        <div className="footer-bottom">
          <p>© {year} {content.brand.name}</p>
        </div>
      </div>
    </footer>
  );
}