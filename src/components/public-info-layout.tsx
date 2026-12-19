import type { ReactNode } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { BrandLink } from "@/components/brand-link";
import { MarketplaceFooter } from "@/components/marketplace-footer";
import "../app/marketplace.css";
import "./public-info-layout.css";

export type PublicInfoSection = {
  id: string;
  title: string;
  content: ReactNode;
};

export function PublicInfoLayout({
  eyebrow,
  title,
  description,
  lastUpdated,
  sections,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  lastUpdated?: string;
  sections?: PublicInfoSection[];
  children?: ReactNode;
}) {
  return (
    <main className="public-info-page">
      <header className="public-info-header">
        <div className="public-info-header-inner">
          <BrandLink className="public-info-brand" />
          <nav aria-label="Main navigation" className="public-info-nav">
            <Link href="/">Marketplace</Link>
            <Link href="/services">Services</Link>
            <Link href="/food">Food</Link>
            <Link href="/service-center">Help</Link>
          </nav>
          <div className="public-info-header-actions">
            <Link href="/login">Log in</Link>
            <Link className="public-info-header-cta" href="/signup">Join SpaciMore</Link>
          </div>
        </div>
      </header>

      <section className="public-info-hero">
        <div className="public-info-hero-inner">
          <span className="public-info-eyebrow"><ShieldCheck aria-hidden="true" size={15} />{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
          {lastUpdated ? <span className="public-info-updated">Last updated: {lastUpdated}</span> : null}
        </div>
      </section>

      <div className={`public-info-content${sections?.length ? "" : " is-single-column"}`}>
        {sections?.length ? (
          <nav aria-label="On this page" className="public-info-toc">
            <strong>ON THIS PAGE</strong>
            {sections.map(({ id, title: sectionTitle }) => (
              <a href={`#${id}`} key={id}>{sectionTitle}</a>
            ))}
          </nav>
        ) : null}
        <article className="public-info-article">
          {sections?.map(({ id, title: sectionTitle, content }) => (
            <section className="public-info-section" id={id} key={id}>
              <h2>{sectionTitle}</h2>
              {content}
            </section>
          ))}
          {children}
          <aside className="public-info-help">
            <div>
              <strong>Need help?</strong>
              <p>Our team can help with questions about your account, orders, or these policies.</p>
            </div>
            <Link href="/contact">Contact SpaciMore <ArrowRight aria-hidden="true" size={16} /></Link>
          </aside>
        </article>
      </div>

      <MarketplaceFooter />
    </main>
  );
}
