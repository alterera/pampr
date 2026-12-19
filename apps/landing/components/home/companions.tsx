import { COMPANIONS } from '@/lib/content';
import { appHref } from '@/lib/site';
import { MediaFrame } from '../media-frame';
import { ButtonLink } from '../ui';

/** A row of portraits to swipe through. The one in the middle comes forward (.deck in globals.css). */
export function Companions() {
  return (
    <section id="companions" aria-labelledby="companions-title" className="tone-dark section-y">
      <div className="shell flex flex-col items-start justify-between gap-7 sm:flex-row sm:items-end">
        <div>
          <h2 id="companions-title" className="title-lg reveal">
            They’ve been expecting you
          </h2>
          <p className="reveal mt-5 max-w-lg leading-relaxed sm:text-lg sm:leading-relaxed">Different cities, different tempers, one thing in common: tonight, you have their attention.</p>
        </div>
        <ButtonLink href={appHref('/signin')} variant="glass" className="shrink-0">
          See who’s here
        </ButtonLink>
      </div>

      <ul
        tabIndex={0}
        aria-label="Companions, scrollable"
        className="deck no-scrollbar mt-10 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 py-1 sm:mt-14 sm:scroll-px-8 sm:gap-5 sm:px-8 min-[82rem]:scroll-px-[calc((100vw-78rem)/2)] min-[82rem]:px-[calc((100vw-78rem)/2)]"
      >
        {COMPANIONS.map((c) => (
          <li key={c.name} className="relative w-[72vw] max-w-[21rem] shrink-0 snap-center sm:snap-start">
            <MediaFrame slot={c.media} sizes="(min-width: 640px) 336px, 72vw" label={false} className="aspect-[3/4] rounded-[2rem]" />
            <div className="glass !absolute inset-x-3 bottom-3 rounded-[1.4rem] px-4 py-3">
              <div className="flex items-baseline justify-between gap-4 text-fg">
                <h3 className="title-sm">{c.name}</h3>
                <p className="text-[0.9375rem]">
                  {c.age}, {c.city}
                </p>
              </div>
              <p className="mt-0.5 text-fg">{c.tease}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
