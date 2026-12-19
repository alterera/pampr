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
          <p className="reveal mt-6 max-w-sm text-lg leading-relaxed">
            Something else on your mind?{' '}
            <Link href="/contact" className="inline-link">
              Ask us
            </Link>
            .
          </p>
        </div>
        <div className="border-t border-rule">
          {FAQS.map((f) => (
            <details key={f.q} name="faq" className="group border-b border-rule">
              <summary className="flex min-h-18 cursor-pointer list-none items-center justify-between gap-6 py-5 text-xl font-bold text-fg">
                {f.q}
                <Plus aria-hidden="true" className="size-6 shrink-0 text-red transition-[rotate] duration-300 ease-cut group-open:rotate-45" />
              </summary>
              <p className="max-w-2xl pb-8 pr-8 text-lg leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
