'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import { CompanionCard, matches } from '@/components/companion-card';
import { useApp } from '@/components/providers';
import { Button, Empty, PageTitle } from '@/components/ui';
import { useCompanions } from '@/components/use-companions';

const GRID = 'grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4';

/** Everyone you can talk to. A tap opens the chat, where they have already written. */
export function Home() {
  const { me } = useApp();
  const all = useCompanions();
  const [query, setQuery] = useState('');
  const [mood, setMood] = useState('');
  const [everyone, setEveryone] = useState(false);

  const group = (all ?? []).filter((c) => matches(c, everyone ? 'EVERYONE' : me!.interestedIn!));
  const moods = [...new Map(group.flatMap((c) => c.categories).map((m) => [m.slug, m.name]))];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = group.filter((c) => {
    const text = [c.name, c.city, c.bio, c.situation, ...c.tags, ...c.languages].join(' ').toLowerCase();
    return (!mood || c.categories.some((m) => m.slug === mood)) && words.every((w) => text.includes(w));
  });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 pt-5 sm:px-8 md:pt-12">
      <p className="text-2xl font-semibold tracking-[-0.045em] text-fg md:hidden">pampr</p>
      <PageTitle>Who are you in the mood for?</PageTitle>
      <div className="flex flex-col gap-4">
        <label className="relative block sm:max-w-sm">
          <span className="sr-only">Search companions</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, city or anything" className="field rounded-full pl-11" />
        </label>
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
      </div>
      {!all ? (
        <div className={GRID} role="status" aria-label="Loading companions">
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
      ) : group.length ? (
        <Empty
          title="Nobody fits that yet"
          action={
            <Button
              variant="glass"
              onClick={() => {
                setQuery('');
                setMood('');
              }}
            >
              Clear search
            </Button>
          }
        />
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
    </div>
  );
}
