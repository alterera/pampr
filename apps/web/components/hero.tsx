'use client';

import type { BannerView } from '@pampr/contracts';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ButtonLink } from './ui';

const EVERY_MS = 6_000;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The big pictures on top of Home. They move on by themselves until someone touches, points at or pauses them. */
export function Hero({ banners }: { banners: BannerView[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(calm);
  const [held, setHeld] = useState(false);
  const many = banners.length > 1;

  const go = useCallback(
    (i: number) => {
      const el = track.current;
      if (el) el.scrollTo({ left: ((i + banners.length) % banners.length) * el.clientWidth, behavior: calm() ? 'instant' : 'smooth' });
    },
    [banners.length],
  );
  useEffect(() => {
    if (!many || paused || held) return;
    const t = setInterval(() => document.visibilityState === 'visible' && go(at + 1), EVERY_MS);
    return () => clearInterval(t);
  }, [many, paused, held, at, go]);

  return (
    <section
      aria-label="Highlights"
      aria-roledescription="carousel"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="relative"
    >
      <ul
        ref={track}
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-[2rem]"
      >
        {banners.map((b, i) => (
          <li
            key={b.id}
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${banners.length}`}
            inert={i !== at}
            className="relative aspect-[4/5] max-h-[68dvh] w-full shrink-0 snap-center snap-always overflow-hidden bg-card sm:aspect-[21/9] sm:max-h-[60dvh]"
          >
            <img src={b.imageUrl} alt="" fetchPriority={i ? 'auto' : 'high'} className="size-full object-cover object-[50%_25%]" />
            <div className="absolute inset-0 flex flex-col justify-end gap-3 bg-gradient-to-t from-ink/90 via-ink/25 to-transparent p-6 pb-14 sm:bg-gradient-to-r sm:from-ink/85 sm:via-ink/35 sm:p-10 sm:pb-14 lg:p-14">
              <h2 className="display-light max-w-xl text-[2rem] sm:text-[2.75rem]">{b.title}</h2>
              {b.text && <p className="max-w-md text-[1.0625rem] text-white/90">{b.text}</p>}
              <ButtonLink href={b.href} className="mt-1 w-fit px-6">
                {b.button}
              </ButtonLink>
            </div>
          </li>
        ))}
      </ul>
      {many && (
        <div className="absolute inset-x-0 bottom-1 flex items-center justify-center gap-1">
          <button type="button" onClick={() => go(at - 1)} aria-label="Previous" className="icon-btn text-white max-sm:hidden">
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex items-center">
            {banners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show ${i + 1}: ${b.title}`}
                aria-current={i === at}
                className="grid h-11 min-w-6 cursor-pointer place-items-center px-1"
              >
                <span className={`block h-1.5 rounded-full transition-all duration-300 ${i === at ? 'w-6 bg-white' : 'w-1.5 bg-white/50'}`} />
              </button>
            ))}
          </div>
          <button type="button" onClick={() => go(at + 1)} aria-label="Next" className="icon-btn text-white max-sm:hidden">
            <ChevronRight className="size-5" />
          </button>
          <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Move on by itself' : 'Stop moving'} className="icon-btn text-white">
            {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
          </button>
        </div>
      )}
    </section>
  );
}
