'use client';

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { FAQS } from '@/lib/faq';

export function FaqSection() {
  return (
    <section aria-labelledby="faq-title" className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4">
      <h2 id="faq-title" className="text-xl font-bold text-white sm:text-2xl">
        Frequently asked questions
      </h2>
      <Accordion className="rounded-2xl border-white/10 bg-white/[0.03]">
        {FAQS.map((f) => (
          <AccordionItem key={f.q} value={f.q} className="border-white/10 data-open:bg-white/[0.03]">
            <AccordionTrigger className="px-4 py-4 text-sm font-semibold text-white hover:no-underline sm:text-base">{f.q}</AccordionTrigger>
            <AccordionContent className="px-4 text-sm leading-relaxed text-zinc-300">{f.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
