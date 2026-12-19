import type { Metadata } from 'next';
import { Home } from './home-client';

export const metadata: Metadata = { title: 'Home' };

export default function Page() {
  return <Home />;
}
