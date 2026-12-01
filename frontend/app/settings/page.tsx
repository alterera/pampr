import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/app-shell';
import { SettingsClient } from './settings-client';

export const metadata: Metadata = { title: 'Settings — Pampr', robots: { index: false } };

export default function SettingsPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <SettingsClient />
    </Suspense>
  );
}
