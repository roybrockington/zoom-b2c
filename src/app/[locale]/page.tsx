import HeroSlider, { type HeroSlide } from "../components/HeroSlider";
import MostWanted from "../components/MostWanted";
import CategoryGrid from "../components/CategoryGrid";
import Newsletter from "../components/Newsletter";
import WebshopProse from "../components/WebshopProse";
import Creators from "../components/Creators";
import CreatorProse from "../components/CreatorProse";

async function getHeroSlides(locale: string): Promise<HeroSlide[]> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/hero-slides?locale=${encodeURIComponent(locale)}`, { next: { revalidate: 300 } });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const slides = await getHeroSlides(locale);
  return (
    <div className="w-full overflow-x-hidden">
      <HeroSlider slides={slides} />
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <MostWanted locale={locale} />
        <Creators />
        <CategoryGrid locale={locale} />
        <Newsletter />
        <CreatorProse />
        <WebshopProse />
      </div>
    </div>
  );
}
