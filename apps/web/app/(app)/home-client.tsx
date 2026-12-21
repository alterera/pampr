'use client';

import type { HomeView } from '@pampr/contracts';
import { useState } from 'react';
import { CompanionCard, matches } from '@/components/companion-card';
import { Hero } from '@/components/hero';
import { PackCard, SeriesCard } from '@/components/product-cards';
import { useApp } from '@/components/providers';
import { Button, Empty, ROW, SectionTitle } from '@/components/ui';
import { useCompanions } from '@/components/use-companions';
import { useLoad } from '@/components/use-load';

const GRID = 'grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4';
const TILE = 'w-[44vw] max-w-60 shrink-0 snap-start sm:w-56';

/** Highlights, everyone you can talk to, private content and shorts. What isn't published yet isn't shown. */
export function Home() {
  const { me } = useApp();
  const all = useCompanions();
  const { data: home } = useLoad<HomeView>('/home');
  const [mood, setMood] = useState('');
  const [everyone, setEveryone] = useState(false);

  const group = (all ?? []).filter((c) => matches(c, everyone ? 'EVERYONE' : me!.interestedIn!));
  const moods = [...new Map(group.flatMap((c) => c.categories).map((m) => [m.slug, m.name]))];
  const shown = group.filter((c) => !mood || c.categories.some((m) => m.slug === mood));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 pt-4 sm:px-8 sm:pt-6">
      <h1 className="sr-only">Home</h1>
      {!!home?.banners.length && <Hero banners={home.banners} />}

      <section aria-labelledby="featured" className="flex flex-col gap-5">
        <SectionTitle id="featured">Featured characters</SectionTitle>
        {moods.length > 0 && (
          <div role="group" aria-label="Mood" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {moods.map(([slug, name]) => (
              <button
                key={slug}
                type="button"
                aria-pressed={mood === slug}
                onClick={() => setMood(mood === slug ? '' : slug)}
                className={`btn shrink-0 ${mood === slug ? 'bg-white text-ink' : 'border border-rule text-fg'}`}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        {!all ? (
          <div className={GRID} role="status" aria-label="Loading characters">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="wait aspect-[3/4]" />
            ))}
          </div>
        ) : shown.length ? (
          <ul className={GRID}>
            {shown.map((c, i) => (
              <li key={c.id}>
                <CompanionCard c={c} eager={i < 4} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            title="Nobody here yet"
            action={
              all.length > 0 && (
                <Button variant="glass" onClick={() => setEveryone(true)}>
                  Show everyone
                </Button>
              )
            }
          />
        )}
      </section>

      {!!home?.packs.length && (
        <section aria-labelledby="private" className="flex flex-col gap-5">
          <SectionTitle id="private" href="/private">
            Unlock private content
          </SectionTitle>
          <ul className={ROW}>
            {home.packs.map((p) => (
              <li key={p.id} className={TILE}>
                <PackCard p={p} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!!home?.shorts.series.length && (
        <section aria-labelledby="shorts" className="flex flex-col gap-5">
          <SectionTitle id="shorts" href="/shorts">
            {!home.shorts.ranked ? 'Shorts' : home.shorts.series.length === 10 ? 'Top 10 Shorts' : 'Top Shorts'}
          </SectionTitle>
          <ul className={ROW}>
            {home.shorts.series.map((s, i) => (
              <li key={s.id} className={TILE}>
                <SeriesCard s={s} rank={home.shorts.ranked ? i + 1 : undefined} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
