import type { Metadata } from 'next';
import { Room } from './room-client';

export const metadata: Metadata = { title: 'Live Action' };

export default function Page() {
  return <Room />;
}
