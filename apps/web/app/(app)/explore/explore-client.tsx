'use client';

import type { InterestedIn } from '@pampr/contracts';
import { useState } from 'react';
import { CompanionCard, matches, WHO } from '@/components/companion-card';
import { FollowButton } from '@/components/follow-button';
import { useApp } from '@/components/providers';
import { Button, Empty, PageTitle, Segmented } from '@/components/ui';
import { useCompanions } from '@/components/use-companions';

export function Explore() {
  const { me } = useApp();
  const all = useCompanions();
  const [who, setWho] = useState<InterestedIn>(me!.interestedIn!);
  const [mood, setMood] = useState('');
  const [city, setCity] = useState('');

  const inGroup = (all ?? []).filter((c) => matches(c, who));
  const moods = [...new Map(inGroup.flatMap((c) => c.categories).map((m) => [m.slug, m.name]))];
  const cities = [...new Set(inGroup.map((c) => c.city))].sort();
  const shown = inGroup.filter((c) => (!mood || c.categories.some((m) => m.slug === mood)) && (!city || c.city === city));
  const reset = () => {
    setMood('');
    setCity('');
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 pt-8 sm:px-8 md:pt-12">
      <PageTitle>Who are you in the mood for?</PageTitle>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Show"
            value={who}
            options={WHO}
            onChange={(v) => {
              setWho(v);
              reset();
            }}
          />
          <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City" className="field w-auto rounded-full bg-ink">
            <option value="">Any city</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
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
      </div>
      {!all ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4" role="status" aria-label="Loading companions">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="wait aspect-[3/4]" />
          ))}
        </div>
      ) : shown.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((c) => (
            <li key={c.id}>
              <CompanionCard c={c}>
                <FollowButton id={c.id} name={c.name} className="w-full" />
              </CompanionCard>
            </li>
          ))}
        </ul>
      ) : (
        <Empty
          title="Nobody fits all of that yet"
          action={
            <Button variant="glass" onClick={reset}>
              Clear filters
            </Button>
          }
        />
      )}
    </div>
  );
}
