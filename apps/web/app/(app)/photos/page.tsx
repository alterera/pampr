import type { Metadata } from 'next';
import { Photos } from './photos-client';

export const metadata: Metadata = { title: 'My photos' };

export default function Page() {
  return <Photos />;
}
