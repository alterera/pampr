import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/app-shell';
import { ProfileClient } from './profile-client';

export default function CompanionPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <ProfileClient />
    </Suspense>
  );
}
