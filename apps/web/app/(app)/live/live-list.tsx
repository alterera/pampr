'use client';

import type { LiveCard as Live } from '@pampr/contracts';
import { LiveCard } from '@/components/product-cards';
import { ButtonLink, Empty, Notice, PageTitle } from '@/components/ui';
import { useLoad } from '@/components/use-load';

/** The rooms that are on right now. */
export function LiveList() {
  const { data, error } = useLoad<Live[]>('/live');
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 pt-8 sm:px-8 md:pt-10">
      <PageTitle sub="Watch together and talk in the room. The characters are AI and their videos are recorded.">Live Action</PageTitle>
      {error && <Notice>{error}</Notice>}
      {!data && !error && <div className="wait h-72" role="status" aria-label="Loading rooms" />}
      {data?.length === 0 && (
        <Empty title="Nobody’s live right now" action={<ButtonLink href="/">See everyone</ButtonLink>}>
          A red Live label on someone’s picture means their room is open.
        </Empty>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
        {data?.map((l) => (
          <li key={l.id}>
            <LiveCard l={l} />
          </li>
        ))}
      </ul>
    </div>
  );
}
