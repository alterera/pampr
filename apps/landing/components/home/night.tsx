import type { CSSProperties } from 'react';
import { NIGHT } from '@/lib/content';
import { MediaFrame } from '../media-frame';

/** The hours of one evening, as cards that stack on top of each other while the visitor scrolls. */
export function Night() {
  return (
    <section id="night" aria-labelledby="night-title" className="tone-dark pb-18 sm:pb-26 lg:pb-36">
      <div className="shell">
        <h2 id="night-title" className="title-lg reveal">
          One evening with Pampr
        </h2>
        <p className="reveal mt-5 max-w-md leading-relaxed sm:text-lg sm:leading-relaxed">It starts with hello. Where it goes is entirely up to you.</p>
        <ol className="mt-10 flex flex-col gap-4 sm:mt-14">
          {NIGHT.map((step, i) => (
            <li
              key={step.time}
              style={{ '--n': i } as CSSProperties}
              className="sticky top-[calc(5.25rem+var(--n)*0.875rem)] grid overflow-clip rounded-[2rem] bg-[#1d1719] shadow-[0_-12px_32px_-12px_rgb(0_0_0/0.7)] md:grid-cols-2"
            >
              <MediaFrame slot={step.media} sizes="(min-width: 768px) 45vw, 92vw" label={false} className="aspect-[16/10] md:order-2 md:aspect-auto md:min-h-[26rem]" />
              <div className="flex flex-col p-6 sm:p-10 lg:p-14">
                <p className="text-fg/80 tabular-nums">{step.time}</p>
                <h3 className="display-light mt-2 text-[clamp(1.6rem,1.3rem+1.5vw,2.75rem)] md:mt-auto">{step.title}</h3>
                <p className="mt-3 max-w-md leading-relaxed sm:mt-5 sm:text-lg sm:leading-relaxed">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
