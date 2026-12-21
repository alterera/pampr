import type { Metadata } from 'next';
import { Clips } from './clips-client';

export const metadata: Metadata = { title: 'Discover' };

export default function Page() {
  return <Clips />;
}
