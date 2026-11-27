import type { Metadata } from 'next';
import { DraftNotice, InfoPage } from '@/components/info-page';

export const metadata: Metadata = { title: 'Contact & Grievance — Pampr' };

export default function ContactPage() {
  return (
    <InfoPage title="Contact &amp; Grievance">
      <p>For help with payments, credits or your account, and for grievances under the IT Rules, 2021, a dedicated contact and Grievance Officer will be listed here.</p>
      <DraftNotice />
    </InfoPage>
  );
}
