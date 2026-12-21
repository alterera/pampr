import type { Metadata } from 'next';
import { Shorts } from './shorts-client';

export const metadata: Metadata = { title: 'Shorts' };

export default function Page() {
  return <Shorts />;
}
