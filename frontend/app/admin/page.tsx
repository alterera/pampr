import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/app-shell';
import { AdminClient } from './admin-client';

export default function AdminPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <AdminClient />
    </Suspense>
  );
}
