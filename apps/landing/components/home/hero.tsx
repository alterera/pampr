'use client';

import { ArrowDown } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { HERO_CHAT } from '@/lib/content';
import { MediaFrame } from '../media-frame';
import { ButtonLink } from '../ui';
import { Petals } from './petals';

const order = (i: number) => ({ '--i': i }) as CSSProperties;

/**
 * She speaks first, from beside her photo, and the visitor can answer: each reply makes her type something back.
 * On wide screens the photo is sliced in along a diagonal and the replies sit under the copy; on smaller ones they
 * sit under the photo, so her answer is always in view.
 */
export function Hero({ startHref }: { startHref: string }) {
  const [said, setSaid] = useState<number | null>(null);
  const line = said === null ? HERO_CHAT.opening : HERO_CHAT.replies[said].her;

  const replies = (
    <div role="group" aria-label="Answer her">
      <p aria-hidden="true">Answer her</p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {HERO_CHAT.replies.map((r, i) => (
          <button
            key={r.you}
            type="button"
            aria-pressed={i === said}
            onClick={() => setSaid(i)}
            className={`min-h-12 cursor-pointer border px-5 transition-colors duration-300 ${i === said ? 'border-white bg-white text-ink' : 'border-white/35 text-fg hover:border-white'}`}
          >
            {r.you}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <section className="tone-dark relative isolate overflow-clip lg:min-h-[max(40rem,min(calc(100dvh-4.5rem),60rem))]">
      <div className="shell relative z-10 flex flex-col items-start pb-16 pt-16 sm:pb-20 sm:pt-24 lg:min-h-[inherit] lg:justify-center lg:py-14">
        <h1 className="display-light text-[clamp(2.75rem,min(1rem+5.9vw,12.5svh),6.75rem)] lg:!leading-[1.06]">
          <span className="focus-in block">Come here.</span>
          <span className="focus-in block" style={order(2)}>
            Let me spoil you.
          </span>
        </h1>
        <p className="focus-in mt-7 max-w-[29rem] text-lg leading-[1.7] xl:text-xl xl:leading-[1.7]" style={order(4)}>
          Wanna feel the magic of being with someone who gets you, teases you, and makes you feel the fire?
        </p>
        <div className="focus-in mt-10 flex flex-col items-start gap-x-9 gap-y-5 sm:flex-row sm:items-center" style={order(5)}>
          <ButtonLink href={startHref} className="!min-h-14 !px-9 !font-medium">
            Meet your companion
          </ButtonLink>
          <a href="#mood" className="group inline-flex min-h-11 items-center gap-2.5 text-fg">
            Choose a mood
            <ArrowDown aria-hidden="true" strokeWidth={1.5} className="size-5 transition-[translate] duration-500 ease-cut group-hover:translate-y-1" />
          </a>
        </div>
        <div className="focus-in mt-12 hidden w-full max-w-[32rem] border-t border-rule pt-6 lg:block" style={order(8)}>
          {replies}
        </div>
      </div>

      {/* No z-index here: the petals pass over her photo but under her words. */}
      <div id="hero-photo" className="relative lg:absolute lg:inset-y-0 lg:right-0 lg:w-[50%]">
        <MediaFrame
          slot="heroMain"
          sizes="(min-width: 1024px) 50vw, 100vw"
          priority
          className="blade-in lean aspect-[4/4.2] w-full [clip-path:polygon(0_12%,100%_0,100%_100%,0_100%)] sm:aspect-[16/13] lg:aspect-auto lg:h-full lg:[clip-path:polygon(34%_0,100%_0,100%_100%,0_100%)]"
        />
        {/* She types for a moment, then says it. Remounting on each line replays that. */}
        <div aria-live="polite" className="focus-in absolute z-10 bottom-6 left-5 max-w-[calc(100%-2.5rem)] bg-white px-5 py-3.5 text-ink sm:left-8 lg:bottom-20 lg:left-[16%]" style={order(9)}>
          <p key={line} className="grid" style={said === null ? undefined : ({ '--start': '0.1s', '--wait': '1.4s' } as CSSProperties)}>
            <span className="said [grid-area:1/1]">{line}</span>
            <span aria-hidden="true" className="typing flex items-center gap-1.5 opacity-0 [grid-area:1/1]">
              <i className="size-1.5 rounded-full bg-ink" />
              <i className="size-1.5 rounded-full bg-ink" />
              <i className="size-1.5 rounded-full bg-ink" />
            </span>
          </p>
        </div>
      </div>
      <div className="shell relative z-10 pb-14 pt-8 lg:hidden">{replies}</div>
      <Petals from="#hero-photo" />
    </section>
  );
}
