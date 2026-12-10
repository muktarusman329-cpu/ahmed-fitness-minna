import Link from "next/link";
import { NewsletterForm } from "@/components/forms/NewsletterForm";
import {
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
  YouTubeIcon,
} from "@/components/ui/Icons";
import { getContent } from "@/server/content";

const RESOURCE_LINKS = [
  { label: "About", href: "/about" },
  { label: "Trainers", href: "/trainers" },
  { label: "Gallery", href: "/gallery" },
  { label: "FAQs", href: "/faq" },
];

const QUICK_LINKS = [
  { label: "Programs", href: "/programs" },
  { label: "Schedule", href: "/schedule" },
  { label: "Pricing", href: "/pricing" },
  { label: "Memberships", href: "/membership" },
];

const PRIVACY_LINKS = [
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms and Conditions", href: "/terms" },
];

function socialIcon(label: string) {
  const value = label.toLowerCase();
  if (value.includes("instagram")) return InstagramIcon;
  if (value.includes("facebook")) return FacebookIcon;
  if (value.includes("linkedin")) return LinkedInIcon;
  if (value.includes("youtube") || value.includes("you tube")) return YouTubeIcon;
  return null;
}

export async function SiteFooter() {
  const content = await getContent();
  const { footer } = content;
  const year = new Date().getFullYear();
  const phoneHref = content.contact.phone.replace(/[^\d+]/g, "");

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-panel">
          <div className="footer-panel__brand">
            {footer.statement ? (
              <p className="footer-panel__statement">{footer.statement}</p>
            ) : null}
            {footer.blurb ? <p className="footer-panel__blurb">{footer.blurb}</p> : null}
            <NewsletterForm />
          </div>

          <nav className="footer-panel__column" aria-labelledby="footer-resources">
            <h2 className="footer-panel__heading" id="footer-resources">
              Resources
            </h2>
            <ul className="footer-panel__links">
              {RESOURCE_LINKS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="footer-panel__column" aria-labelledby="footer-quick-links">
            <h2 className="footer-panel__heading" id="footer-quick-links">
              Quick links
            </h2>
            <ul className="footer-panel__links">
              {QUICK_LINKS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="footer-panel__column" aria-labelledby="footer-privacy">
            <h2 className="footer-panel__heading" id="footer-privacy">
              Privacy
            </h2>
            <ul className="footer-panel__links">
              {PRIVACY_LINKS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="footer-panel__column" aria-labelledby="footer-contact">
            <h2 className="footer-panel__heading" id="footer-contact">
              Contact info
            </h2>
            <ul className="footer-panel__contact">
              {content.contact.phone ? (
                <li>
                  <a href={`tel:${phoneHref}`}>{content.contact.phone}</a>
                </li>
              ) : null}
              {content.contact.email ? (
                <li>
                  <a href={`mailto:${content.contact.email}`}>{content.contact.email}</a>
                </li>
              ) : null}
              {content.contact.address ? <li>{content.contact.address}</li> : null}
            </ul>
          </div>
        </div>

        <div className="footer-panel__bottom">
          {content.socials.length ? (
            <ul className="footer-panel__socials">
              {content.socials.map((social) => {
                const Icon = socialIcon(social.label);
                return (
                  <li key={`${social.label}-${social.href}`}>
                    <a
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={social.label}
                    >
                      {Icon ? (
                        <Icon size="control" aria-hidden="true" />
                      ) : (
                        <span aria-hidden="true">
                          {social.label.trim().slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : (
            <span aria-hidden="true" />
          )}
          <p>
            © {year} {content.brand.name}. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
