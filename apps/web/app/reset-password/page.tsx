import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/ui';
import { ResetPassword } from './reset-password-client';

export const metadata: Metadata = { title: 'New password' };

export default function Page() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <ResetPassword />
    </Suspense>
  );
}
