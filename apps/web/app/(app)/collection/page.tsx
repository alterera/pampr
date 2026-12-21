import type { Metadata } from 'next';
import { Collection } from './collection-client';

export const metadata: Metadata = { title: 'Collection' };

export default function Page() {
  return <Collection />;
}
