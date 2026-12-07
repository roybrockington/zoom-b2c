"use client";

import Image from "next/image";
import { Link } from "@i18n/navigation";
import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";

/** A slide as returned by GET /api/hero-slides?locale=… (managed in Admin → Slides); link_slug is already in that locale. */
export type HeroSlide = {
  id: number;
  heading: string;
  subheading: string | null;
  image_url: string;
  link_type: "category" | "product";
  link_slug: string;
};

function slideHref(slide: HeroSlide) {
  return slide.link_type === "product"
    ? { pathname: "/products/[slug]" as const, params: { slug: slide.link_slug } }
    : { pathname: "/categories/[slug]" as const, params: { slug: slide.link_slug } };
}

const AUTOPLAY_INTERVAL = 5000;

export default function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const t = useTranslations("home.heroSlider");
  const count = slides.length;

  const prev = useCallback(() => {
    setCurrent((c) => (c - 1 + count) % count);
  }, [count]);

  const next = useCallback(() => {
    setCurrent((c) => (c + 1) % count);
  }, [count]);

  useEffect(() => {
    if (paused || count < 2) return;
    const id = setInterval(next, AUTOPLAY_INTERVAL);
    return () => clearInterval(id);
  }, [paused, next, count]);

  if (count === 0) return null;

  return (
    <div
      className="relative w-full overflow-hidden bg-zinc-900"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Slides */}
      <div
        className="flex transition-transform duration-500 ease-in-out"
        style={{ transform: `translateX(-${current * 100}%)` }}
      >
        {slides.map((slide, i) => (
          <div key={slide.id} className="relative w-full shrink-0">
            <div className="relative h-[420px] w-full sm:h-[500px] lg:h-[560px]">
              <Image
                src={slide.image_url}
                alt={slide.heading}
                fill
                priority={i === 0}
                className="object-cover"
                sizes="100vw"
              />
              {/* Gradient overlay */}
              <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
            </div>

            {/* Text content */}
            <div className="absolute inset-0 flex items-center">
              <div className="mx-auto w-full max-w-7xl px-6 sm:px-10 lg:px-16">
                {slide.subheading && (
                  <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-zinc-300">
                    {slide.subheading}
                  </p>
                )}
                <h2 className="max-w-xl text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-5xl">
                  {slide.heading}
                </h2>
                <Link
                  href={slideHref(slide)}
                  className="mt-6 inline-block rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100"
                >
                  {t("showMore")}
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>

      {count > 1 && (<>
      {/* Prev / Next arrows */}
      <button
        onClick={prev}
        aria-label="Previous slide"
        className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white transition hover:bg-black/60"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
      </button>
      <button
        onClick={next}
        aria-label="Next slide"
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white transition hover:bg-black/60"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>

      {/* Dot indicators */}
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
        {slides.map((_, i) => (
          <button
            key={i}
            onClick={() => setCurrent(i)}
            aria-label={`Go to slide ${i + 1}`}
            className={`h-2 rounded-full transition-all duration-300 ${
              i === current ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80"
            }`}
          />
        ))}
      </div>
      </>)}
    </div>
  );
}
