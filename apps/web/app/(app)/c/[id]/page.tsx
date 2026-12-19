import type { Metadata } from 'next';
import { Profile } from './profile-client';

export const metadata: Metadata = { title: 'Profile' };

export default function Page() {
  return <Profile />;
}
