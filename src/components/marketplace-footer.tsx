"use client";

import Image from "next/image";
import Link from "next/link";
import {
  Camera,
  MapPin,
  MessageCircle,
  Music2,
  Play,
  Store,
  UsersRound,
} from "lucide-react";
import { BrandLink } from "@/components/brand-link";

export function MarketplaceFooter() {
  return (
    <footer className="market-footer market-home-footer">
      <div className="market-container footer-promo-row">
        <section className="footer-app-promo" aria-labelledby="footer-app-promo-title">
          <div>
            <h2 id="footer-app-promo-title">SpaciMore, wherever you go</h2>
            <p>Shop everyday finds, discover local services and earn rewards with the SpaciMore app.</p>
          </div>
          <div className="footer-app-badges">
            <a href="#" aria-label="Download on the App Store">
              <Image alt="" height={400} sizes="145px" src="/app-store-badge.png" width={400} />
            </a>
            <a href="#" aria-label="Get it on Google Play">
              <Image alt="" height={400} sizes="145px" src="/google-play-badge.png" width={400} />
            </a>
          </div>
        </section>
        <section className="footer-grow-promo" aria-labelledby="footer-grow-promo-title">
          <div>
            <h2 id="footer-grow-promo-title">Grow with SpaciMore</h2>
            <p>Join our community and turn your store, skills or network into opportunity.</p>
          </div>
          <div className="footer-grow-actions">
            <Link href="/sell-on-spacimore"><Store aria-hidden="true" size={16} />As a Seller</Link>
            <Link href="/earn-with-us"><UsersRound aria-hidden="true" size={16} />Become an Agent</Link>
          </div>
        </section>
      </div>
      <div className="market-container footer-main">
        <div className="footer-brand-column">
          <BrandLink className="footer-brand" />
          <p className="footer-tagline">Smart Shopping. Delivered.</p>
          <p className="footer-description">Shop from trusted markets and stores across Nigeria without leaving home.</p>
          <p className="footer-address">
            <MapPin aria-hidden="true" size={15} />
            <span>23 Golden Valley Estate,<br />Port Harcourt, Rivers State, Nigeria</span>
          </p>
          <div className="footer-socials" aria-label="Social links">
            <a href="#" aria-label="Facebook"><MessageCircle aria-hidden="true" size={16} /></a>
            <a href="#" aria-label="Instagram"><Camera aria-hidden="true" size={16} /></a>
            <a href="#" aria-label="YouTube"><Play aria-hidden="true" size={16} /></a>
            <a href="#" aria-label="TikTok"><Music2 aria-hidden="true" size={16} /></a>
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
          <Link href="/earn-with-us">Become an Agent</Link>
          <Link href="/sell-on-spacimore">Sell on SpaciMore</Link>
          <Link href="/storage">Locations</Link>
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
        <div className="market-container footer-bottom">
          <span>© 2026 SpaciMore. All rights reserved.</span>
          <span>Built for Nigerian communities</span>
        </div>
      </div>
    </footer>
  );
}
