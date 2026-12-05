import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { getWhatsAppHref } from "@/lib/site";
import { getContent } from "@/server/content";

const EXPLORE_LINKS = [
  { label: "Programs", href: "/programs" },
  { label: "Schedule", href: "/schedule" },
  { label: "Pricing", href: "/pricing" },
];

const COMPANY_LINKS = [
  { label: "About", href: "/about" },
  { label: "Trainers", href: "/trainers" },
  { label: "Gallery", href: "/gallery" },
];

export async function SiteFooter() {
  const content = await getContent();
  const whatsappHref = getWhatsAppHref(
    content.contact.whatsappNumber,
    `Hi ${content.brand.shortName}, I have a question about the gym.`,
  );
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand-column">
            <Logo brand={content.brand} className="footer-logo" />
          </div>

          <nav className="footer-column" aria-labelledby="footer-explore">
            <h2 className="footer-heading" id="footer-explore">
              Explore
            </h2>
            <ul className="footer-links">
              {EXPLORE_LINKS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="footer-column" aria-labelledby="footer-company">
            <h2 className="footer-heading" id="footer-company">
              Company
            </h2>
            <ul className="footer-links">
              {COMPANY_LINKS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="footer-column footer-column--connect" aria-labelledby="footer-connect">
            <h2 className="footer-heading" id="footer-connect">
              Connect
            </h2>
            <ul className="footer-links">
              <li>
                <Link href="/contact">Contact</Link>
              </li>
              {whatsappHref ? (
                <li>
                  <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                    WhatsApp
                  </a>
                </li>
              ) : null}
              {content.socials.map((social) => (
                <li key={social.href}>
                  <a href={social.href} target="_blank" rel="noopener noreferrer">
                    {social.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="footer-bottom">
          <p>
            © {year} {content.brand.name}
          </p>
          <ul className="footer-bottom__links">
            <li>
              <Link href="/privacy">Privacy Policy</Link>
            </li>
            <li>
              <Link href="/terms">Terms and Conditions</Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
