import type { Metadata } from 'next';
import { Explore } from './explore-client';

export const metadata: Metadata = { title: 'Explore' };

export default function Page() {
  return <Explore />;
}
