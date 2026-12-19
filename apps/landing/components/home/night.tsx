import { NIGHT } from '@/lib/content';
import { MediaFrame } from '../media-frame';

/** A real sequence (the hours of one evening), so the times carry the order. */
export function Night() {
  return (
    <section id="night" aria-labelledby="night-title" className="section-y">
      <div className="shell grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div className="lg:sticky lg:top-36 lg:self-start">
          <h2 id="night-title" className="title-lg reveal">
            One evening with Pampr
          </h2>
          <p className="reveal mt-5 max-w-sm text-lg leading-relaxed">It starts with hello. Where it goes is entirely up to you.</p>
        </div>
        <ol className="relative flex flex-col gap-16 pl-7 sm:gap-24 sm:pl-12">
          {NIGHT.map((step, i) => (
            <li key={step.time} className="relative">
              {i === 0 && <span aria-hidden="true" className="draw absolute -left-7 top-2 h-[calc(300%+8rem)] w-px bg-linear-to-b from-champagne via-rose-hot to-transparent sm:-left-12" />}
              <span aria-hidden="true" className="absolute -left-7 top-2.5 size-2.5 -translate-x-1/2 rounded-full bg-champagne sm:-left-12" />
              <p className="text-champagne tabular-nums">{step.time}</p>
              <h3 className="reveal mt-2 font-display text-3xl leading-tight text-cream sm:text-4xl">{step.title}</h3>
              <p className="reveal mt-4 max-w-lg text-lg leading-relaxed">{step.text}</p>
              <MediaFrame slot={step.media} sizes="(min-width: 1024px) 640px, 88vw" className="reveal mt-7 aspect-[4/3] rounded-3xl" />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
