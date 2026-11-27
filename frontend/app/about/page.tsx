import type { Metadata } from 'next';
import { DraftNotice, InfoPage } from '@/components/info-page';

export const metadata: Metadata = { title: 'About — Pampr' };

export default function AboutPage() {
  return (
    <InfoPage title="About">
      <p>Pampr is an AI companion and lifestyle content platform made for India. Discover AI companions with their own personalities, explore their photo posts, and chat one-on-one in Hinglish, Hindi or English.</p>
      <DraftNotice />
    </InfoPage>
  );
}
