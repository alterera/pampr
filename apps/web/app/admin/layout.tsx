import { Suspense } from 'react';
import { SignedIn } from '@/components/shell';
import { FullPageSpinner } from '@/components/ui';

/** The admin panel has its own navigation, so it sits outside the app's shell. */
export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <SignedIn>{children}</SignedIn>
    </Suspense>
  );
}
