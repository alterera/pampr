import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/ui';
import { Welcome } from './welcome-client';

export const metadata: Metadata = { title: 'Welcome' };

export default function Page() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Welcome />
    </Suspense>
  );
}
