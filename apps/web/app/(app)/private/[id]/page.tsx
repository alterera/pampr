import type { Metadata } from 'next';
import { PackView } from './pack-client';

export const metadata: Metadata = { title: 'Private content' };

export default function Page() {
  return <PackView />;
}
