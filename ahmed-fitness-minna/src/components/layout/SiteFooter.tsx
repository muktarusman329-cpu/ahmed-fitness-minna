import Link from "next/link";
import { ClockIcon, MailIcon, MapPinIcon, MessageIcon, PhoneIcon } from "@/components/ui/Icons";
import { Logo } from "@/components/ui/Logo";
import { formatClockTime } from "@/lib/format";
import { getWhatsAppHref } from "@/lib/site";
import { getContent } from "@/server/content";
import { hasPhotoCredits } from "@/server/photo-credits";
import { FooterNewsletter } from "./FooterNewsletter";

export async function SiteFooter() {
  const content = await getContent();
  const whatsappHref = getWhatsAppHref(
    content.contact.whatsappNumber,
    `Hi ${content.brand.shortName}, I have a question about the gym.`,
  );
  const showPhotoCredits = await hasPhotoCredits();
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="container">
        <hr className="footer-divider" />
        <div className="footer-grid">
          {/* Brand + newsletter column */}
          <div className="footer-brand-column">
            <Logo brand={content.brand} className="footer-logo" />
            <h2 className="footer-brand-heading">{content.hero.headline}</h2>
            <p className="footer-brand-text">{content.brand.tagline}</p>

            <FooterNewsletter />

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

          {/* Explore navigation column */}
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

          {/* Visit / contact column */}
          <div className="footer-column">
            <h2 className="footer-heading">Visit</h2>
            <address className="footer-contact">
              <p>
                <MapPinIcon size={14} aria-hidden="true" />
                <span>{content.contact.address}</span>
              </p>
              <p>
                <PhoneIcon size={14} aria-hidden="true" />
                <a href={`tel:${content.contact.phone.replace(/[^\d+]/g, "")}`}>
                  {content.contact.phone}
                </a>
              </p>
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

          {/* Hours + legal column */}
          <div className="footer-column">
            <h2 className="footer-heading">Opening hours</h2>
            {content.hours.length > 0 ? (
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
            ) : (
              <p className="footer-muted">Contact us for current opening hours.</p>
            )}
            <ul className="footer-links footer-links--legal">
              <li>
                <Link href="/privacy">Privacy</Link>
              </li>
              <li>
                <Link href="/terms">Terms</Link>
              </li>
              {showPhotoCredits ? (
                <li>
                  <Link href="/credits">Photo credits</Link>
                </li>
              ) : null}
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© {year} {content.brand.name}. All rights reserved.</p>
          <p>
            <Link href="/join">Book a free trial</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}