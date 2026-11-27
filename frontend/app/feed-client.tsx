'use client';

import { use, useEffect, useMemo, useState } from 'react';
import { browser } from 'react-dom';
import { AppShell } from '@/components/app-shell';
import { CreatorsRow } from '@/components/discover/creators-row';
import { FaqSection } from '@/components/discover/faq-section';
import { HeroCarousel } from '@/components/discover/hero-carousel';
import { SiteFooter } from '@/components/discover/site-footer';
import { CREATORS_SLUG, TrendingSection } from '@/components/discover/trending-section';
import { useApp } from '@/components/providers';
import type { Category, CompanionCard } from '@/lib/types';

export function FeedClient() {
  use(browser('The feed depends on the signed-in session.'));
  return (
    <AppShell fullBleed>
      <Discover />
    </AppShell>
  );
}

/** Discover homepage: hero → trending (filterable) → creators → FAQ → footer. */
function Discover() {
  const { call } = useApp();
  const [companions, setCompanions] = useState<CompanionCard[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    // Categories are optional decoration: the page still works if they fail.
    call<Category[]>('/categories').then(setCategories).catch(() => setCategories([]));
    call<CompanionCard[]>('/companions').then(setCompanions).catch((e: Error) => setError(e.message));
  }, [call]);

  const creators = useMemo(() => companions?.filter((c) => c.categories.some((x) => x.slug === CREATORS_SLUG)) ?? [], [companions]);

  if (error) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-6">
        <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>
      </div>
    );
  }

  if (!companions) return <DiscoverSkeleton />;

  if (companions.length === 0) {
    return (
      <div className="flex flex-1 flex-col">
        <p className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 text-sm text-zinc-400">No companions yet. An admin can add them from the Admin page.</p>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-10 pb-2 sm:gap-14 sm:pt-6">
      <HeroCarousel companions={companions} />
      <TrendingSection companions={companions} categories={categories} active={filter} onFilter={setFilter} />
      <CreatorsRow companions={creators} />
      <FaqSection />
      <SiteFooter />
    </div>
  );
}

function DiscoverSkeleton() {
  return (
    <div className="flex flex-col gap-10 sm:pt-6" aria-busy="true" aria-label="Loading">
      <div className="h-[62svh] min-h-[380px] max-h-[620px] animate-pulse bg-white/5 sm:mx-auto sm:h-[440px] sm:w-full sm:max-w-5xl sm:rounded-3xl" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4">
        <div className="h-7 w-64 animate-pulse rounded-lg bg-white/5" />
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      </div>
    </div>
  );
}
