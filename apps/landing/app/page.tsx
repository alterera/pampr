import type { Metadata } from 'next';
import { Closing } from '@/components/home/closing';
import { Companions } from '@/components/home/companions';
import { Features } from '@/components/home/features';
import { Hero } from '@/components/home/hero';
import { MoodPicker } from '@/components/home/mood-picker';
import { Night } from '@/components/home/night';
import { Pricing } from '@/components/home/pricing';
import { Privacy } from '@/components/home/privacy';
import { Questions } from '@/components/home/questions';
import { Reviews } from '@/components/home/reviews';
import { appHref } from '@/lib/site';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function HomePage() {
  return (
    <>
      <Hero startHref={appHref('/signin')} />
      <MoodPicker startHref={appHref('/signin')} />
      <Features />
      <Companions />
      <Night />
      <Reviews />
      <Privacy />
      <Pricing />
      <Questions />
      <Closing />
    </>
  );
}
