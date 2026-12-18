'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from '@/components/ui/carousel';
import { api as fetchApi } from '@/lib/api';
import { inr } from '@/lib/plans';
import type { SubscriptionPlan } from '@pampr/contracts';

const AUTOPLAY_MS = 5500;

interface HeroSlide {
  src: string;
  /** CSS object-position: keeps the subject in frame when the wide image is cropped on phones. */
  focus: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: { label: string; href: string };
}

const SLIDES: HeroSlide[] = [
  {
    src: '/images/hero/hero-1.webp',
    focus: '66% center',
    eyebrow: 'Meet your companions',
    title: 'Always there. Always yours.',
    body: 'Chat with companions who remember you, any time of day.',
    cta: { label: 'Explore companions', href: '#trending' },
  },
  {
    src: '/images/hero/hero-2.webp',
    focus: '60% center',
    eyebrow: 'Premium',
    title: 'Full Live Actions',
    body: 'Live actions, 18+ images and videos are coming to Premium soon.',
    cta: { label: 'Get Premium', href: '/pricing' },
  },
  {
    src: '/images/hero/hero-1.webp',
    focus: '66% center',
    eyebrow: 'Premium',
    title: 'Go Premium',
    body: 'Unlimited messages and 100 tokens every month. One-time payment, no auto-renewal.',
    cta: { label: 'See plans', href: '/pricing' },
  },
];

/** Full-width image hero: three slides, swipe, dots, gentle autoplay. */
export function HeroCarousel() {
  const [api, setApi] = useState<CarouselApi>();
  const [index, setIndex] = useState(0);
  const count = SLIDES.length;
  const [fromPrice, setFromPrice] = useState<number | null>(null);

  // "Plans from ₹X/month" uses live prices so the hero never shows a stale offer.
  useEffect(() => {
    fetchApi<SubscriptionPlan[]>('/subscriptions/plans')
      .then((plans) => setFromPrice(plans.length ? Math.min(...plans.map((p) => p.perMonthInr)) : null))
      .catch(() => setFromPrice(null));
  }, []);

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

  return (
    <section aria-roledescription="carousel" aria-label="Featured" className="relative sm:mx-auto sm:max-w-5xl sm:px-4">
      <Carousel setApi={setApi} opts={{ loop: true }}>
        <CarouselContent className="-ml-0">
          {SLIDES.map((s, i) => (
            <CarouselItem key={i} className="pl-0" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`}>
              <div className="relative h-[62svh] min-h-[380px] max-h-[620px] overflow-hidden sm:h-[440px] sm:rounded-3xl">
                <img
                  src={s.src}
                  alt=""
                  loading={i === 0 ? 'eager' : 'lazy'}
                  fetchPriority={i === 0 ? 'high' : 'auto'}
                  style={{ objectPosition: s.focus }}
                  className="absolute inset-0 size-full bg-zinc-900 object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/30 to-transparent sm:bg-gradient-to-r sm:from-zinc-950/90 sm:via-zinc-950/30" />
                <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-5 pb-10 sm:max-w-md sm:p-8 sm:pb-12">
                  <span className="w-fit rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-white backdrop-blur">{s.eyebrow}</span>
                  <h2 className="text-3xl font-bold leading-tight text-white sm:text-4xl">{s.title}</h2>
                  <p className="text-sm text-zinc-200 sm:text-base">
                    {i === SLIDES.length - 1 && fromPrice ? `Plans from ${inr(fromPrice)}/month. ${s.body}` : s.body}
                  </p>
                  <Link
                    href={s.cta.href}
                    className="mt-1 flex w-fit items-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-500/20 transition hover:brightness-110"
                  >
                    {s.cta.label} <ArrowRight className="size-4" />
                  </Link>
                </div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>

      <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5" role="tablist" aria-label="Choose slide">
        {SLIDES.map((_, i) => (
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
