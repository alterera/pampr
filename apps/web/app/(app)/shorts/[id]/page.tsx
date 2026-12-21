import type { Metadata } from 'next';
import { SeriesView } from './series-client';

export const metadata: Metadata = { title: 'Shorts' };

export default function Page() {
  return <SeriesView />;
}
