import { COMPANIONS } from '@/lib/content';
import { appHref } from '@/lib/site';
import { MediaFrame } from '../media-frame';
import { Tilt } from '../tilt';
import { ButtonLink } from '../ui';

export function Companions() {
  return (
    <section id="companions" aria-labelledby="companions-title" className="section-y">
      <div className="shell flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
        <div className="max-w-2xl">
          <h2 id="companions-title" className="title-lg reveal">
            They’ve been expecting you
          </h2>
          <p className="reveal mt-5 max-w-lg text-lg leading-relaxed">Different cities, different tempers, one thing in common: tonight, you have their attention.</p>
        </div>
        <ButtonLink href={appHref('/signin')} variant="line" className="shrink-0">
          See who’s here
        </ButtonLink>
      </div>

      <ul
        tabIndex={0}
        aria-label="Companions, scrollable"
        className="no-scrollbar mt-12 flex snap-x snap-mandatory scroll-px-5 gap-5 overflow-x-auto px-5 pb-4 pt-2 sm:scroll-px-8 sm:gap-7 sm:px-8 xl:scroll-px-[max(2rem,calc((100vw-72rem)/2))] xl:px-[max(2rem,calc((100vw-72rem)/2))]"
      >
        {COMPANIONS.map((c, i) => (
          <li key={c.name} className={`w-[72vw] max-w-[18rem] shrink-0 snap-start ${i % 2 ? 'sm:mt-12' : ''}`}>
            <Tilt>
              <MediaFrame slot={c.media} sizes="(min-width: 640px) 288px, 72vw" className="arch aspect-[4/5.4]" />
            </Tilt>
            <h3 className="mt-5 font-display text-2xl text-cream">{c.name}</h3>
            <p className="mt-1 text-sm text-dusk">
              {c.age}, {c.city}
            </p>
            <p className="mt-2 leading-relaxed">{c.tease}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
