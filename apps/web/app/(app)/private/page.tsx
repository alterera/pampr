import type { Metadata } from 'next';
import { PrivateContent } from './private-client';

export const metadata: Metadata = { title: 'Private content' };

export default function Page() {
  return <PrivateContent />;
}
