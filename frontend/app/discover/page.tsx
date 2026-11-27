import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/app-shell';
import { FeedClient } from './feed-client';

export const metadata: Metadata = { title: 'Discover — Pampr' };

export default function DiscoverPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <FeedClient />
    </Suspense>
  );
}
