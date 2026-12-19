'use client';

import { useEffect, useRef, useState } from 'react';
import { MOODS } from '@/lib/content';
import { ButtonLink } from '../ui';
import { Flower, FLOWER_LABEL } from './flower';

const FIRST = Math.max(0, MOODS.findIndex((m) => m.id === 'flirt'));

/** Four buds from her bouquet, one per mood. The chosen one blooms, and the note that came with it can be read. */
export function MoodPicker({ startHref }: { startHref: string }) {
  const [active, setActive] = useState(FIRST);
  const [seen, setSeen] = useState(false); // the first flower waits for the visitor before it opens
  const garden = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.45 },
    );
    if (garden.current) observer.observe(garden.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="mood" aria-labelledby="mood-title" className="tone-dark overflow-clip">
      <div className="shell grid gap-y-8 py-18 sm:gap-y-12 sm:py-28 lg:grid-cols-[1.25fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-20 lg:gap-y-14 lg:py-36">
        <div className="lg:col-start-2 lg:self-end">
          <h2 id="mood-title" className="display-light text-[clamp(2.25rem,1.4rem+2.7vw,4rem)]">
            How do you want to be pampered tonight?
          </h2>
          <p className="mt-5 max-w-sm leading-relaxed sm:text-lg sm:leading-relaxed">Pick a flower from her bouquet. Each one comes with a note.</p>
        </div>

        <div ref={garden} role="group" aria-labelledby="mood-title" className="flex lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {MOODS.map((m, i) => {
            const on = i === active;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                aria-label={m.label}
                onClick={() => {
                  setActive(i);
                  setSeen(true);
                }}
                className={`group min-w-0 basis-0 cursor-pointer transition-[flex-grow] duration-1000 ease-cut focus-visible:-outline-offset-2 ${on ? 'grow-[2.4]' : 'grow'}`}
              >
                <span className="pointer-events-none relative block h-[17rem] sm:h-[28rem] lg:h-[35rem]">
                  <span className="absolute inset-y-0 left-1/2 -translate-x-1/2">
                    <Flower kind={m.flower} open={on && seen} />
                  </span>
                </span>
                {/* The picked one gets the flower's own gradient and its full name. */}
                <span className={`mt-4 inline-flex min-h-11 items-center whitespace-nowrap rounded-full sm:text-lg ${on ? `pop px-4 font-bold shadow-[inset_0_1px_2px_rgb(255_255_255/0.6)] sm:px-5 ${FLOWER_LABEL[m.flower].pill}` : `font-medium ${FLOWER_LABEL[m.flower].text}`}`} key={on ? 'on' : 'off'}>
                  {on ? m.label : m.label.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>

        {/* All four notes share one cell, so the page never jumps between them. */}
        <div className="lg:col-start-2 lg:row-start-2">
          <div aria-live="polite" className="grid border-t border-rule pt-7">
            {MOODS.map((m, i) => (
              <figure key={m.id} className={`[grid-area:1/1] ${i === active ? 'focus-in' : 'invisible'}`}>
                <blockquote className="text-pretty text-[1.35rem] font-light leading-[1.45] text-fg sm:text-[1.75rem]">{m.note}</blockquote>
                <figcaption className="mt-4 leading-relaxed">
                  <span className="text-fg">{m.companion}.</span> {m.hint}
                </figcaption>
              </figure>
            ))}
          </div>
          <ButtonLink href={startHref} variant="glass" className="mt-7">
            Write back to her
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
