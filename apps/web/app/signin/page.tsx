import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/ui';
import { SignIn } from './signin-client';

export const metadata: Metadata = { title: 'Sign in' };

export default function Page() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <SignIn />
    </Suspense>
  );
}
