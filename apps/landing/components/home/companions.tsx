import { COMPANIONS } from '@/lib/content';
import { appHref } from '@/lib/site';
import { MediaFrame } from '../media-frame';
import { ButtonLink } from '../ui';

export function Companions() {
  return (
    <section id="companions" aria-labelledby="companions-title" className="tone-dark section-y">
      <div className="shell flex flex-col items-start justify-between gap-8 sm:flex-row sm:items-end">
        <div>
          <h2 id="companions-title" className="title-lg reveal max-w-[11ch]">
            They’ve been expecting you
          </h2>
          <p className="reveal mt-6 max-w-lg text-lg leading-relaxed">Different cities, different tempers, one thing in common: tonight, you have their attention.</p>
        </div>
        <ButtonLink href={appHref('/signin')} variant="line" className="shrink-0">
          See who’s here
        </ButtonLink>
      </div>

      <ul
        tabIndex={0}
        aria-label="Companions, scrollable"
        className="no-scrollbar mt-12 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 py-1 sm:scroll-px-8 sm:gap-6 sm:px-8 min-[82rem]:scroll-px-[calc((100vw-78rem)/2)] min-[82rem]:px-[calc((100vw-78rem)/2)]"
      >
        {COMPANIONS.map((c) => (
          <li key={c.name} className="group w-[74vw] max-w-[19.5rem] shrink-0 snap-start">
            <MediaFrame
              slot={c.media}
              sizes="(min-width: 640px) 312px, 74vw"
              className="aspect-[4/5] transition-[clip-path] duration-500 ease-cut [clip-path:polygon(0_0,100%_0,100%_100%,0_100%)] group-hover:[clip-path:polygon(0_0,100%_7%,100%_100%,0_93%)]"
            />
            <div className="mt-4 flex items-baseline justify-between gap-4 border-b-2 border-fg pb-3">
              <h3 className="title-sm">{c.name}</h3>
              <p>
                {c.age}, {c.city}
              </p>
            </div>
            <p className="mt-3 text-lg leading-snug">{c.tease}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
