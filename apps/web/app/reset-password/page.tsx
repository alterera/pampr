import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/app-shell';
import { ResetPasswordClient } from './reset-password-client';

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <ResetPasswordClient />
    </Suspense>
  );
}
