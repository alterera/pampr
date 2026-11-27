import type { Metadata } from 'next';
import { DraftNotice, InfoPage } from '@/components/info-page';

export const metadata: Metadata = { title: 'Terms of Service — Pampr' };

export default function TermsPage() {
  return (
    <InfoPage title="Terms of Service">
      <DraftNotice />
    </InfoPage>
  );
}
