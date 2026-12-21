"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BadgeCheck, Gift, MapPin } from "lucide-react";
import { heroSlides } from "@/lib/marketplace-hero-slides";

// Restore this component to bring back the original homepage split-layout hero slider.
export function MarketplaceHomeHeroSliderBackup() {
  const [activeHeroSlide, setActiveHeroSlide] = useState(0);

  useEffect(() => {
    const slideTimer = window.setInterval(() => {
      setActiveHeroSlide((current) => (current + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(slideTimer);
  }, []);

  return (
    <section className="market-hero-layout" aria-label="Featured offers">
      {heroSlides.map((slide, index) => {
        const KickerIcon = slide.KickerIcon;
        return (
          <div
            aria-hidden={index !== activeHeroSlide}
            className={`market-promo${index === activeHeroSlide ? " is-active" : ""}`}
            key={slide.kicker}
          >
            <div className="promo-copy">
              <div className="promo-kicker">
                <span className="promo-kicker-icon" aria-hidden="true"><KickerIcon size={14} /></span>
                <span>{slide.kicker}</span>
              </div>
              <h1>{slide.title}</h1>
              <h3>{slide.description}</h3>
              <div className="promo-actions">
                {"primary" in slide && slide.primary && (
                  <Link className="promo-primary-action" href={slide.primaryHref}>
                    {slide.primary}
                  </Link>
                )}
                {slide.secondary && (
                  <Link className="promo-secondary-action" href={slide.secondaryHref}>{slide.secondary}</Link>
                )}
              </div>
              <ul className="promo-highlights" aria-label="Marketplace benefits">
                <li><BadgeCheck aria-hidden="true" size={17} />Verified Sellers</li>
                <li><MapPin aria-hidden="true" size={17} />Local Fulfilment</li>
                <li><Gift aria-hidden="true" size={17} />Rewards on every order</li>
                <li><BadgeCheck aria-hidden="true" size={17} />Secure Payments</li>
              </ul>
            </div>
            <div className="promo-image">
              <Image
                alt={slide.alt}
                fill
                loading={index === activeHeroSlide ? "eager" : "lazy"}
                sizes="(max-width: 1020px) 100vw, 48vw"
                src={slide.image}
              />
            </div>
          </div>
        );
      })}
      <div className="promo-slide-dots" aria-label="Choose hero slide">
        {heroSlides.map((slide, index) => (
          <button
            aria-label={`Show slide ${index + 1}: ${slide.kicker}`}
            aria-current={index === activeHeroSlide ? "true" : undefined}
            className={index === activeHeroSlide ? "is-active" : ""}
            key={slide.kicker}
            onClick={() => setActiveHeroSlide(index)}
            type="button"
          />
        ))}
      </div>
    </section>
  );
}
