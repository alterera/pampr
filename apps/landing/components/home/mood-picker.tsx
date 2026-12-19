'use client';

import { useEffect, useRef, useState } from 'react';
import { MOODS } from '@/lib/content';
import { ButtonLink } from '../ui';
import { Flower } from './flower';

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
      <div className="shell grid gap-y-12 py-24 sm:py-32 lg:grid-cols-[1.25fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-20 lg:gap-y-14 lg:py-36">
        <div className="lg:col-start-2 lg:self-end">
          <h2 id="mood-title" className="display-light text-[clamp(2.25rem,1.4rem+2.7vw,4rem)]">
            How do you want to be pampered tonight?
          </h2>
          <p className="mt-6 max-w-sm text-lg leading-[1.7]">Pick a flower from her bouquet. Each one comes with a note.</p>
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
                <span className="pointer-events-none relative block h-[19rem] sm:h-[28rem] lg:h-[35rem]">
                  <span className="absolute inset-y-0 left-1/2 -translate-x-1/2">
                    <Flower kind={m.flower} open={on && seen} />
                  </span>
                </span>
                <span className={`mt-5 inline-block border-b pb-1.5 transition-colors duration-500 sm:text-lg ${on ? 'border-fg text-fg' : 'border-transparent group-hover:text-fg'}`}>{m.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>

        {/* All four notes share one cell, so the page never jumps between them. */}
        <div className="lg:col-start-2 lg:row-start-2">
          <div aria-live="polite" className="grid border-t border-rule pt-8">
            {MOODS.map((m, i) => (
              <figure key={m.id} className={`[grid-area:1/1] ${i === active ? 'focus-in' : 'invisible'}`}>
                <blockquote className="text-pretty text-2xl font-light leading-[1.45] text-fg sm:text-[1.75rem]">{m.note}</blockquote>
                <figcaption className="mt-5 leading-relaxed">
                  <span className="text-fg">{m.companion}.</span> {m.hint}
                </figcaption>
              </figure>
            ))}
          </div>
          <ButtonLink href={startHref} variant="line" className="mt-10 !min-h-14 !border !px-9 !font-medium">
            Write back to her
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
