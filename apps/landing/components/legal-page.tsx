import type { ReactNode } from 'react';
import { PageIntro } from './page-intro';

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

/** Long-form legal text with a contents list that stays in view on wide screens. */
export function LegalPage({ title, intro, updated, sections }: { title: string; intro: string; updated: string; sections: LegalSection[] }) {
  return (
    <>
      <PageIntro title={title}>
        <p>{intro}</p>
        <p className="mt-4 text-base text-dusk">Last updated {updated}</p>
      </PageIntro>
      <div className="shell grid gap-12 pb-24 sm:pb-32 lg:grid-cols-[16rem_1fr] lg:gap-20">
        <nav aria-label="On this page" className="lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8rem)] lg:self-start lg:overflow-y-auto">
          <h2 className="font-semibold text-champagne">On this page</h2>
          <ul className="mt-2 grid sm:grid-cols-2 sm:gap-x-6 lg:grid-cols-1">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="inline-flex min-h-11 items-center transition-colors hover:text-cream">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex max-w-[42rem] flex-col gap-12">
          {sections.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
              <h2 id={`${s.id}-title`} className="font-display text-3xl leading-tight text-cream">
                {s.title}
              </h2>
              <div className="mt-4 flex flex-col gap-4 text-[1.0625rem] leading-[1.75] [&_a]:text-cream [&_a]:underline [&_a]:decoration-champagne/60 [&_a]:underline-offset-4 [&_li]:pl-1.5 [&_strong]:font-semibold [&_strong]:text-cream [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2.5 [&_ul]:pl-5 [&_ul]:marker:text-champagne">
                {s.body}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
