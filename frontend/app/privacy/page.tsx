import type { Metadata } from 'next';
import { DraftNotice, InfoPage } from '@/components/info-page';

export const metadata: Metadata = { title: 'Privacy Policy — Pampr' };

export default function PrivacyPage() {
  return (
    <InfoPage title="Privacy Policy">
      <DraftNotice />
    </InfoPage>
  );
}
