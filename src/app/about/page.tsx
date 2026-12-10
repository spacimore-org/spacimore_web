import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  MapPin,
  MessageCircle,
  Music2,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { BrandLink } from "@/components/brand-link";
import "../marketplace.css";
import "./about.css";

export const metadata: Metadata = {
  title: "About Us | SpaciMore",
  description: "Learn how SpaciMore connects Nigerian communities with trusted shopping, services, storage and earning opportunities.",
};

export default function AboutPage() {
  return (
    <main className="about-page">
      <header className="about-header">
        <div className="about-header-inner">
          <BrandLink className="about-brand" />
          <nav aria-label="Main navigation" className="about-nav">
            <Link href="/">Marketplace</Link>
            <Link href="/#services">Services</Link>
            <Link href="/#storage">Storage</Link>
            <Link href="/#earn-with-us">Earn with Us</Link>
          </nav>
          <div className="about-header-actions">
            <Link href="/login">Log In</Link>
            <Link className="about-get-started" href="/signup">Get Started</Link>
          </div>
        </div>
      </header>

      <section className="about-hero">
        <div className="about-hero-content">
          <span className="about-eyebrow"><Sparkles aria-hidden="true" size={14} /> About SpaciMore</span>
          <h1>Making everyday opportunities <span>accessible.</span></h1>
          <p>We connect people to trusted stores, skilled professionals, useful spaces and simple ways to earn, all in one marketplace.</p>
        </div>
      </section>

      <section className="about-story">
        <div className="about-story-image">
          <Image src="/hero.png" alt="A lively Nigerian market community" fill priority sizes="(max-width: 800px) 100vw, 50vw" />
          <div className="about-story-badge"><strong>2024</strong><span>Founded in Nigeria</span></div>
        </div>
        <div className="about-story-copy">
          <span className="about-section-label">OUR STORY</span>
          <h2>Built for the way communities move.</h2>
          <p>SpaciMore began with a simple idea: people should be able to discover great products and practical services without unnecessary distance or complexity.</p>
          <p>What started as a marketplace is growing into a connected platform for shopping, artisan bookings, storage, agents, referrals and rewards. We bring customers, businesses and local opportunities closer together.</p>
          <Link className="about-story-link" href="/signup">Explore SpaciMore <ArrowRight aria-hidden="true" size={18} /></Link>
        </div>
      </section>

      <section className="about-values">
        <div className="about-section-heading">
          <span className="about-section-label">WHAT GUIDES US</span>
          <h2>Our values</h2>
          <p>Simple principles shape every experience we build.</p>
        </div>
        <div className="about-values-grid">
          <article>
            <span className="about-value-icon"><Users aria-hidden="true" size={25} /></span>
            <h3>Community First</h3>
            <p>We create opportunities that help local businesses and customers grow together.</p>
          </article>
          <article>
            <span className="about-value-icon"><ShieldCheck aria-hidden="true" size={25} /></span>
            <h3>Trust</h3>
            <p>Clear information, honest connections and secure experiences come before everything else.</p>
          </article>
          <article>
            <span className="about-value-icon"><BadgeCheck aria-hidden="true" size={25} /></span>
            <h3>Reliability</h3>
            <p>We make every marketplace interaction practical, dependable and easy to complete.</p>
          </article>
          <article>
            <span className="about-value-icon"><Zap aria-hidden="true" size={25} /></span>
            <h3>Efficiency</h3>
            <p>We simplify discovery and delivery so people spend less time searching and more time doing.</p>
          </article>
        </div>
      </section>

      <section className="about-metrics">
        <div className="about-metric"><strong>50+</strong><span>Markets &amp; Stores</span></div>
        <div className="about-metric"><strong>10K+</strong><span>Community Members</span></div>
        <div className="about-metric"><strong>6</strong><span>Ways to Participate</span></div>
        <div className="about-metric"><strong>1</strong><span>Connected Marketplace</span></div>
      </section>

      <section className="about-cta">
        <div>
          <span className="about-section-label">BUILD WITH US</span>
          <h2>One platform. Many opportunities.</h2>
          <p>Shop, find trusted services, rent or share space, act as an agent, or earn through referrals and rewards.</p>
        </div>
        <Link className="about-cta-button" href="/signup">Get Started <ArrowRight aria-hidden="true" size={18} /></Link>
      </section>

      <footer className="market-footer">
        <div className="market-container footer-main">
          <div className="footer-brand-column">
            <BrandLink className="footer-brand" />
            <p className="footer-tagline">Smart Shopping. Delivered.</p>
            <p className="footer-description">Shop from trusted markets and stores across Nigeria without leaving home.</p>
            <p className="footer-address"><MapPin aria-hidden="true" size={15} /><span>23 Golden Valley Estate,<br />Port Harcourt, Rivers State, Nigeria</span></p>
            <div className="footer-app-title">Get the app</div>
            <div className="footer-app-badges">
              <a href="#" aria-label="Download on the App Store"><span className="footer-app-icon">●</span><span><small>Download on the</small><strong>App Store</strong></span></a>
              <a href="#" aria-label="Get it on Google Play"><span className="footer-app-icon footer-play-icon">▶</span><span><small>GET IT ON</small><strong>Google Play</strong></span></a>
            </div>
            <div className="footer-socials" aria-label="Social links">
              <a href="#" aria-label="Facebook"><MessageCircle size={16} /></a>
              <a href="#" aria-label="Instagram"><Camera size={16} /></a>
              <a href="#" aria-label="YouTube"><Play size={16} /></a>
              <a href="#" aria-label="TikTok"><Music2 size={16} /></a>
            </div>
          </div>

          <nav className="footer-link-column" aria-label="Company">
            <b>Company</b>
            <Link href="/about">About Us</Link>
            <Link href="/signup">Careers</Link>
            <Link href="/signup">Press</Link>
            <Link href="/signup">Blog</Link>
          </nav>
          <nav className="footer-link-column" aria-label="Resources">
            <b>Resources</b>
            <Link href="/about">How It Works</Link>
            <Link href="/signup">Become an Agent</Link>
            <Link href="/sell-on-spacimore">Sell on SpaciMore</Link>
            <Link href="#storage">Locations</Link>
          </nav>
          <nav className="footer-link-column" aria-label="Support">
            <b>Support</b>
            <Link href="/service-center">Help Center</Link>
            <Link href="/contact">Contact Us</Link>
            <Link href="/service-center">Safety</Link>
            <Link href="/service-center">FAQs</Link>
          </nav>
          <nav className="footer-link-column" aria-label="Legal">
            <b>Legal</b>
            <Link href="/terms">Terms of Service</Link>
            <Link href="/privacy-policy">Privacy Policy</Link>
            <Link href="/privacy-policy#cookies-and-security">Cookie Policy</Link>
            <Link href="/return-policy">Refund Policy</Link>
            <Link href="/dashboard/account/close-account">Delete Account</Link>
          </nav>
        </div>

        <div className="footer-info-band">
          <div className="market-container footer-info-grid">
            <nav aria-label="Help and useful links">
              <b>NEED HELP?</b>
              <Link href="/contact">Chat with us</Link>
              <Link href="/service-center">Help Center</Link>
              <Link href="/contact">Contact Us</Link>
            </nav>
            <nav aria-label="Useful links">
              <b>USEFUL LINKS</b>
              <Link href="/service-center">Service Center</Link>
              <Link href="/sell-on-spacimore">Sell on SpaciMore</Link>
              <Link href="/sell-on-spacimore">Vendor Hub</Link>
              <Link href="/return-policy">Return Policy</Link>
            </nav>
            <nav aria-label="About SpaciMore">
              <b>ABOUT SPACIMORE</b>
              <Link href="/about">About us</Link>
              <Link href="/signup">Careers</Link>
              <Link href="/terms">Terms and Conditions</Link>
              <Link href="/privacy-policy">Privacy Notice</Link>
            </nav>
            <nav aria-label="Payment methods">
              <b>PAYMENT METHODS</b>
              <div className="footer-payment-methods"><span>Paystack</span><span>Visa</span><span>Mastercard</span></div>
            </nav>
          </div>
          <div className="market-container footer-bottom"><span>© 2026 SpaciMore. All rights reserved.</span><span>Built for Nigerian communities</span></div>
        </div>
      </footer>
    </main>
  );
}
