"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { heroSlides } from "@/lib/marketplace-hero-slides";

export function LoginServiceSlider() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const activeSlide = heroSlides[activeIndex];
  const KickerIcon = activeSlide.KickerIcon;

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);

    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    if (isPaused || prefersReducedMotion) return;

    const interval = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % heroSlides.length);
    }, 6000);

    return () => window.clearInterval(interval);
  }, [isPaused, prefersReducedMotion]);

  return (
    <div
      className="login-service-slider"
      aria-label="Marketplace services"
      aria-roledescription="carousel"
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
          setIsPaused(false);
        }
      }}
      onFocusCapture={() => setIsPaused(true)}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      role="region"
    >
      <article
        key={activeSlide.kicker}
        className="login-service-slide"
        aria-label={`Slide ${activeIndex + 1} of ${heroSlides.length}`}
        aria-roledescription="slide"
      >
        <div className="login-service-art" aria-hidden="true">
          <Image
            alt=""
            className="login-service-image"
            fill
            preload={activeIndex === 0}
            sizes="(min-width: 761px) 25vw, 100vw"
            src={activeSlide.image}
          />
        </div>

        <div className="login-service-copy">
          <p className="login-service-kicker">
            <KickerIcon aria-hidden="true" size={15} strokeWidth={2.2} />
            {activeSlide.kicker}
          </p>
          <h2 className="login-service-title">{activeSlide.title}</h2>
          <p className="login-service-description">{activeSlide.description}</p>
        </div>

        <nav className="login-service-pagination" aria-label="Choose a service highlight">
          {heroSlides.map((slide, index) => (
            <button
              key={slide.kicker}
              aria-label={`Show ${slide.kicker}`}
              aria-pressed={index === activeIndex}
              className={index === activeIndex ? "is-active" : ""}
              onClick={() => setActiveIndex(index)}
              type="button"
            />
          ))}
        </nav>
      </article>
    </div>
  );
}
