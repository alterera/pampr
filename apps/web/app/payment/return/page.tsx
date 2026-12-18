import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/app-shell';
import { ReturnClient } from './return-client';

export const metadata: Metadata = { title: 'Payment — Pampr', robots: { index: false } };

export default function PaymentReturnPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <ReturnClient />
    </Suspense>
  );
}
