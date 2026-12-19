import { Suspense } from 'react';
import { Shell } from '@/components/shell';
import { FullPageSpinner } from '@/components/ui';

/** Everything behind sign-in. The shell only renders in the browser, because it depends on the session cookie. */
export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
