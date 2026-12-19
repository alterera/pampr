import { REVIEWS, REVIEWS_ARE_SAMPLES } from '@/lib/content';

function Row({ copy = false }: { copy?: boolean }) {
  return (
    <ul aria-hidden={copy || undefined} className={`flex shrink-0 gap-5 pr-5 ${copy ? 'marquee-copy' : ''}`}>
      {REVIEWS.map((r) => (
        <li key={r.name} className="flex w-[17.5rem] shrink-0 flex-col justify-between gap-6 rounded-3xl border border-blush/12 bg-wine-800/60 p-6 sm:w-[22rem] sm:p-7">
          <p className="text-lg leading-relaxed text-cream">{r.text}</p>
          <p className="text-dusk">
            {r.name}, {r.city}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Reviews() {
  return (
    <section aria-labelledby="reviews-title" className="section-y overflow-clip">
      <div className="shell">
        <h2 id="reviews-title" className="title-lg reveal">
          What they say the morning after
        </h2>
        {REVIEWS_ARE_SAMPLES && <p className="mt-4 text-dusk">Sample reviews while we’re in preview. Real ones will replace them.</p>}
      </div>
      <div className="marquee-wrap no-scrollbar mt-12" tabIndex={0} role="group" aria-label="Reviews">
        <div className="marquee flex w-max">
          <Row />
          <Row copy />
        </div>
      </div>
    </section>
  );
}
