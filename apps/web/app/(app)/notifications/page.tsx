import type { Metadata } from 'next';
import { Notifications } from './notifications-client';

export const metadata: Metadata = { title: 'Notifications' };

export default function Page() {
  return <Notifications />;
}
