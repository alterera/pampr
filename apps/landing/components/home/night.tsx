import { NIGHT } from '@/lib/content';
import { MediaFrame } from '../media-frame';

/** A real sequence (the hours of one evening), so the times carry the order. */
export function Night() {
  return (
    <section id="night" aria-labelledby="night-title" className="tone-dark pb-20 sm:pb-26 lg:pb-32">
      <div className="shell border-t border-rule pt-20 sm:pt-26 lg:pt-32">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <h2 id="night-title" className="title-lg reveal">
            One evening with Pampr
          </h2>
          <p className="reveal max-w-sm text-lg leading-relaxed">It starts with hello. Where it goes is entirely up to you.</p>
        </div>
        <ol className="mt-14 border-b border-rule">
          {NIGHT.map((step) => (
            <li key={step.time} className="grid gap-x-12 gap-y-6 border-t border-rule py-10 md:grid-cols-[1fr_1fr] lg:grid-cols-[13rem_1fr_26rem] lg:py-12">
              <p className="display text-4xl tabular-nums md:col-span-2 lg:col-span-1 lg:text-5xl">{step.time}</p>
              <div>
                <h3 className="title-sm reveal">{step.title}</h3>
                <p className="reveal mt-4 max-w-md text-lg leading-relaxed">{step.text}</p>
              </div>
              <MediaFrame slot={step.media} sizes="(min-width: 1024px) 416px, (min-width: 768px) 45vw, 90vw" className="reveal aspect-[4/3]" />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
