'use client';

import { ArrowRight, Coins } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useApp } from '@/components/providers';
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from '@/components/ui/carousel';
import type { CompanionCard } from '@/lib/types';

const AUTOPLAY_MS = 5500;
const MAX_FEATURED = 5;

/** Full-width hero: featured companions + one promo slide. Swipe, dots, gentle autoplay. */
export function HeroCarousel({ companions }: { companions: CompanionCard[] }) {
  const { openPurchase } = useApp();
  const [api, setApi] = useState<CarouselApi>();
  const [index, setIndex] = useState(0);
  const featured = companions.slice(0, MAX_FEATURED);
  const count = featured.length + 1;

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setIndex(api.selectedScrollSnap());
    api.on('select', onSelect);
    api.on('reInit', onSelect);

    // Autoplay until the user touches it; never for reduced-motion users.
    let timer: ReturnType<typeof setInterval> | undefined;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      timer = setInterval(() => {
        if (document.visibilityState === 'visible') api.scrollNext();
      }, AUTOPLAY_MS);
    }
    const stop = () => clearInterval(timer);
    api.on('pointerDown', stop);
    return () => {
      stop();
      api.off('select', onSelect);
      api.off('reInit', onSelect);
      api.off('pointerDown', stop);
    };
  }, [api]);

  const slide = 'relative h-[62svh] min-h-[380px] max-h-[620px] overflow-hidden sm:h-[440px] sm:rounded-3xl';

  return (
    <section aria-roledescription="carousel" aria-label="Featured" className="relative sm:mx-auto sm:max-w-5xl sm:px-4">
      <Carousel setApi={setApi} opts={{ loop: true }}>
        <CarouselContent className="-ml-0">
          {featured.map((c, i) => (
            <CarouselItem key={c.id} className="pl-0" aria-label={`${i + 1} of ${count}`}>
              <div className={slide}>
                {/* Square profile photo on phones, wide cover on larger screens: only one is downloaded. */}
                <picture>
                  {c.coverPhotoUrl && <source media="(min-width: 640px)" srcSet={c.coverPhotoUrl} />}
                  <img
                    src={c.profilePhotoUrl ?? c.coverPhotoUrl ?? ''}
                    alt=""
                    loading={i === 0 ? 'eager' : 'lazy'}
                    fetchPriority={i === 0 ? 'high' : 'auto'}
                    className="absolute inset-0 size-full bg-zinc-900 object-cover"
                  />
                </picture>
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-5 pb-10 sm:max-w-lg sm:p-8 sm:pb-12">
                  <span className="w-fit rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-white backdrop-blur">Featured</span>
                  <h2 className="text-3xl font-bold leading-tight text-white sm:text-4xl">
                    {c.name}, {c.age}
                  </h2>
                  <p className="line-clamp-2 text-sm text-zinc-200 sm:text-base">{c.bio}</p>
                  <Link
                    href={`/c/${c.id}`}
                    className="mt-1 flex w-fit items-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-500/20 transition hover:brightness-110"
                  >
                    Meet {c.name} <ArrowRight className="size-4" />
                  </Link>
                </div>
              </div>
            </CarouselItem>
          ))}
          <CarouselItem className="pl-0" aria-label={`${count} of ${count}`}>
            <div className={`${slide} flex items-end bg-gradient-to-br from-rose-600 via-fuchsia-700 to-indigo-900`}>
              <div className="absolute -right-16 -top-16 size-72 rounded-full bg-white/10 blur-3xl" />
              <div className="relative flex flex-col gap-3 p-5 pb-10 sm:max-w-lg sm:p-8 sm:pb-12">
                <Coins className="size-10 text-amber-300" />
                <h2 className="text-3xl font-bold leading-tight text-white sm:text-4xl">Credits that never expire</h2>
                <p className="text-sm text-white/80 sm:text-base">1 credit per message, charged only after you get a reply. Packs start at ₹69. Pay with UPI.</p>
                <button
                  onClick={() => openPurchase()}
                  className="mt-1 w-fit rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100"
                >
                  See credit packs
                </button>
              </div>
            </div>
          </CarouselItem>
        </CarouselContent>
      </Carousel>

      <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5" role="tablist" aria-label="Choose slide">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={index === i}
            aria-label={`Slide ${i + 1}`}
            onClick={() => api?.scrollTo(i)}
            className={`h-1.5 rounded-full transition-all ${index === i ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/60'}`}
          />
        ))}
      </div>
    </section>
  );
}
