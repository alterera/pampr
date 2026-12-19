import { Plus } from 'lucide-react';
import Link from 'next/link';
import { FAQS } from '@/lib/content';

export function Questions() {
  return (
    <section id="questions" aria-labelledby="questions-title" className="section-y">
      <div className="shell grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div>
          <h2 id="questions-title" className="title-lg reveal">
            Before you lean in
          </h2>
          <p className="reveal mt-5 max-w-sm text-lg leading-relaxed">
            Something else on your mind?{' '}
            <Link href="/contact" className="text-cream underline decoration-champagne/60 underline-offset-4 hover:decoration-champagne">
              Ask us
            </Link>
            .
          </p>
        </div>
        <div className="border-t border-blush/15">
          {FAQS.map((f) => (
            <details key={f.q} name="faq" className="group border-b border-blush/15">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-4 text-lg font-semibold text-cream sm:text-xl">
                {f.q}
                <Plus aria-hidden="true" className="size-5 shrink-0 text-champagne transition-transform duration-300 group-open:rotate-45" />
              </summary>
              <p className="max-w-2xl pb-7 pr-8 text-lg leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
