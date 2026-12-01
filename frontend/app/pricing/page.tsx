import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/app-shell';
import { PricingClient } from './pricing-client';

export const metadata: Metadata = { title: 'Choose your Plan — Pampr' };

export default function PricingPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <PricingClient />
    </Suspense>
  );
}
