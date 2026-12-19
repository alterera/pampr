import { Plus } from 'lucide-react';
import Link from 'next/link';
import { FAQS } from '@/lib/content';

export function Questions() {
  return (
    <section id="questions" aria-labelledby="questions-title" className="tone-dark section-y">
      <div className="shell grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div>
          <h2 id="questions-title" className="title-lg reveal">
            Before you lean in
          </h2>
          <p className="reveal mt-5 max-w-sm leading-relaxed sm:text-lg sm:leading-relaxed">
            Something else on your mind?{' '}
            <Link href="/contact" className="inline-link">
              Ask us
            </Link>
            .
          </p>
        </div>
        <div className="self-start rounded-[1.75rem] bg-card px-5 sm:px-8">
          {FAQS.map((f) => (
            <details key={f.q} name="faq" className="group border-b border-rule last:border-0">
              <summary className="flex min-h-15 cursor-pointer list-none items-center justify-between gap-6 py-4 text-fg sm:text-lg">
                {f.q}
                <Plus aria-hidden="true" strokeWidth={1.75} className="size-5 shrink-0 transition-[rotate] duration-300 ease-cut group-open:rotate-45" />
              </summary>
              <p className="max-w-2xl pb-6 pr-8 leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
