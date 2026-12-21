import type { Metadata } from 'next';
import { LiveList } from './live-list';

export const metadata: Metadata = { title: 'Live Action' };

export default function Page() {
  return <LiveList />;
}
