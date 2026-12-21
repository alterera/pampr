'use client';

import type { PackCard as Pack } from '@pampr/contracts';
import { PackCard } from '@/components/product-cards';
import { useApp } from '@/components/providers';
import { ButtonLink, Empty, Notice, PageTitle } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const GRID = 'grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4';

/** Everything on sale from the characters they like. */
export function PrivateContent() {
  const { me } = useApp();
  const { data, error } = useLoad<Pack[]>('/packs');
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 pt-8 sm:px-8 md:pt-10">
      <PageTitle
        sub={
          me?.premium
            ? 'Photos and long videos you won’t get in chat. Open a pack with tokens once, and it’s yours for good.'
            : 'Photos and long videos you won’t get in chat. Tokens to open them come with every Premium plan.'
        }
      >
        Private content
      </PageTitle>
      {error && <Notice>{error}</Notice>}
      {!data && !error && (
        <div className={GRID} role="status" aria-label="Loading private content">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="wait aspect-[3/4]" />
          ))}
        </div>
      )}
      {data?.length === 0 && (
        <Empty title="Nothing here yet" action={<ButtonLink href="/">Meet everyone</ButtonLink>}>
          The first packs are on their way.
        </Empty>
      )}
      <ul className={GRID}>
        {data?.map((p) => (
          <li key={p.id}>
            <PackCard p={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}
