'use client';

import type { Category, CompanionCard } from '@pampr/contracts';
import { CompanionTile } from './companion-tile';

export const CREATORS_SLUG = 'creators';
/** Below this many companions a second row would look sparse, so the rail is single-row. */
const TWO_ROW_MIN = 6;

/**
 * "Explore Trending Characters": data-driven filter pills + a full-bleed rail.
 * Two rows scroll together (CSS grid flowing by column + scroll-snap); on phones
 * ~3 cards are visible with the 4th peeking to invite a swipe.
 */
export function TrendingSection({
  companions,
  categories,
  active,
  onFilter,
}: {
  companions: CompanionCard[];
  categories: Category[];
  active: string;
  onFilter: (slug: string) => void;
}) {
  const pills = categories.filter((c) => c.slug !== CREATORS_SLUG && c.companionCount > 0);
  const shown = active === 'all' ? companions : companions.filter((c) => c.categories.some((x) => x.slug === active));
  const twoRows = shown.length >= TWO_ROW_MIN;

  return (
    <section id="trending" aria-labelledby="trending-title" className="flex scroll-mt-20 flex-col gap-4">
      <div className="mx-auto w-full max-w-5xl px-4">
        <h2 id="trending-title" className="text-xl font-bold text-white sm:text-2xl">
          Explore Trending Characters
        </h2>
      </div>

      {pills.length > 0 && (
        <div className="no-scrollbar mx-auto flex w-full max-w-5xl gap-2 overflow-x-auto px-4" role="group" aria-label="Filter by category">
          {[{ slug: 'all', name: 'All' }, ...pills].map((p) => {
            const on = active === p.slug;
            return (
              <button
                key={p.slug}
                aria-pressed={on}
                onClick={() => onFilter(p.slug)}
                className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                  on ? 'border-transparent bg-white text-zinc-900' : 'border-white/15 bg-white/5 text-zinc-300 hover:border-white/30 hover:text-white'
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      )}

      {shown.length === 0 ? (
        <p className="mx-auto w-full max-w-5xl px-4 text-sm text-zinc-400">No companions in this category yet.</p>
      ) : (
        <div
          className={`no-scrollbar grid snap-x snap-mandatory scroll-px-4 auto-cols-[calc((100%_-_2.25rem)/3.3)] grid-flow-col gap-3 overflow-x-auto overscroll-x-contain px-4 sm:auto-cols-[180px] lg:auto-cols-[200px] lg:px-[max(1rem,calc((100%_-_64rem)/2_+_1rem))] ${
            twoRows ? 'grid-rows-2' : 'grid-rows-1'
          }`}
        >
          {shown.map((c, i) => (
            <CompanionTile key={c.id} c={c} priority={i < 6} />
          ))}
        </div>
      )}
    </section>
  );
}
