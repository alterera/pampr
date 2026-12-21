'use client';

import type { SeriesCard as Series } from '@pampr/contracts';
import { SeriesCard } from '@/components/product-cards';
import { ButtonLink, Empty, Notice, PageTitle } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4';

/** Every series. A short is one episode of one of them. */
export function Shorts() {
  const { data, error } = useLoad<Series[]>('/series');
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 pt-8 sm:px-8 md:pt-10">
      <PageTitle sub="Short episodes, one story at a time. The first episode of every series is free.">Shorts</PageTitle>
      {error && <Notice>{error}</Notice>}
      {!data && !error && (
        <div className={GRID} role="status" aria-label="Loading series">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="wait aspect-[9/14]" />
          ))}
        </div>
      )}
      {data?.length === 0 && (
        <Empty title="No series yet" action={<ButtonLink href="/">Meet everyone</ButtonLink>}>
          The first one is on its way.
        </Empty>
      )}
      <ul className={GRID}>
        {data?.map((s) => (
          <li key={s.id}>
            <SeriesCard s={s} />
          </li>
        ))}
      </ul>
    </div>
  );
}
