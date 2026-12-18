import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/app-shell';
import { SignInClient } from './signin-client';

export default function SignInPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <SignInClient />
    </Suspense>
  );
}
