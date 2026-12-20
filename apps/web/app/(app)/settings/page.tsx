import type { Metadata } from 'next';
import { Settings } from './settings-client';

export const metadata: Metadata = { title: 'Your profile' };

export default function Page() {
  return <Settings />;
}
