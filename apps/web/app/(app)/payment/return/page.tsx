import type { Metadata } from 'next';
import { PaymentReturn } from './return-client';

export const metadata: Metadata = { title: 'Payment' };

export default function Page() {
  return <PaymentReturn />;
}
