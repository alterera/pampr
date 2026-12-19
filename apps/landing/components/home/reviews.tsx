import { REVIEWS, REVIEWS_ARE_SAMPLES } from '@/lib/content';

function Row({ copy = false }: { copy?: boolean }) {
  return (
    <ul aria-hidden={copy || undefined} className={`flex shrink-0 ${copy ? 'marquee-copy' : ''}`}>
      {REVIEWS.map((r) => (
        <li key={r.name} className="flex w-[18rem] shrink-0 flex-col justify-between gap-10 border-r border-rule px-6 py-8 sm:w-[24rem] sm:px-8">
          <p className="text-xl font-medium leading-snug text-fg">{r.text}</p>
          <p>
            {r.name}, {r.city}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Reviews() {
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="tone-light section-y overflow-clip">
      <div className="shell">
        <h2 id="reviews-title" className="title-lg reveal">
          What they say the morning after
        </h2>
        {REVIEWS_ARE_SAMPLES && <p className="mt-5">Sample reviews while we’re in preview. Real ones will replace them.</p>}
      </div>
      <div className="marquee-wrap no-scrollbar mt-12 border-y border-rule" tabIndex={0} role="group" aria-label="Reviews">
        <div className="marquee flex w-max">
          <Row />
          <Row copy />
        </div>
      </div>
    </section>
  );
}
