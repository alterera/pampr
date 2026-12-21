import type { Metadata } from 'next';
import { Premium } from './premium-client';

export const metadata: Metadata = { title: 'Subscription' };

export default function Page() {
  return <Premium />;
}
