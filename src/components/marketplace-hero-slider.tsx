"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { HubHeroSlide } from "@/lib/hub-hero-slides";

export function MarketplaceHeroSlider({
  ariaLabel,
  slides,
}: {
  ariaLabel: string;
  slides: readonly HubHeroSlide[];
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeSlide = slides[activeIndex];
  const KickerIcon = activeSlide.KickerIcon;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const showSlide = (offset: number) => {
    setActiveIndex((current) => (current + offset + slides.length) % slides.length);
  };

  return (
    <section
      aria-label={ariaLabel}
      aria-roledescription="carousel"
      className="market-section-hero"
      style={{ position: "relative" }}
    >
      <Image
        alt={activeSlide.alt}
        className="market-section-hero-image"
        fill
        key={activeSlide.image}
        loading={activeIndex === 0 ? undefined : "eager"}
        priority={activeIndex === 0}
        sizes="(max-width: 760px) 100vw, 1467px"
        src={activeSlide.image}
        unoptimized
      />
      <div aria-live="polite" className="market-section-hero-copy" key={activeSlide.kicker}>
        <div className="market-section-hero-kicker">
          <KickerIcon aria-hidden="true" size={15} />
          <span>{activeSlide.kicker}</span>
        </div>
        <h1>{activeSlide.title}</h1>
        <p>{activeSlide.description}</p>
        <div className="market-section-hero-actions">
          {activeSlide.primary && (
            <Link className="market-section-hero-primary" href={activeSlide.primaryHref}>
              {activeSlide.primary}
            </Link>
          )}
          {activeSlide.secondary && activeSlide.secondaryHref && (
            <Link className="market-section-hero-secondary" href={activeSlide.secondaryHref}>
              {activeSlide.secondary}
            </Link>
          )}
        </div>
      </div>
      <div className="market-section-hero-controls">
        <button aria-label="Previous slide" onClick={() => showSlide(-1)} type="button">
          <ChevronLeft aria-hidden="true" size={18} />
        </button>
        <div className="market-section-hero-dots" role="group" aria-label="Choose a slide">
          {slides.map((slide, index) => (
            <button
              aria-label={`Show slide ${index + 1}: ${slide.kicker}`}
              aria-pressed={index === activeIndex}
              className={index === activeIndex ? "is-active" : ""}
              key={slide.kicker}
              onClick={() => setActiveIndex(index)}
              type="button"
            />
          ))}
        </div>
        <button aria-label="Next slide" onClick={() => showSlide(1)} type="button">
          <ChevronRight aria-hidden="true" size={18} />
        </button>
      </div>
    </section>
  );
}
