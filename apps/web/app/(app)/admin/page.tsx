import type { Metadata } from 'next';
import { Admin } from './admin-client';

export const metadata: Metadata = { title: 'Admin' };

export default function Page() {
  return <Admin />;
}
