import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <div className="shell flex min-h-[65dvh] flex-col items-start justify-center py-24">
      <h1 className="font-display text-[clamp(2.75rem,1.6rem+5vw,5rem)] leading-[1.02] tracking-[-0.02em] text-cream">Nobody’s waiting here</h1>
      <p className="mt-6 max-w-md text-lg leading-relaxed">This page doesn’t exist, or it has moved. The home page is much better company.</p>
      <ButtonLink href="/" className="mt-9">
        Take me home
      </ButtonLink>
    </div>
  );
}
