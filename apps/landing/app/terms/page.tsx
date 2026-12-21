import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, type LegalSection } from '@/components/legal-page';
import { BUSINESS_ADDRESS, BUSINESS_NAME, SUPPORT_EMAIL } from '@/lib/site';

// Follows how the free limits and Premium work in the app today. A lawyer should review this text before launch.

export const metadata: Metadata = {
  title: 'Terms of service',
  description: 'The rules for using Pampr, including Premium, tokens, refunds and what isn’t allowed.',
  alternates: { canonical: '/terms' },
};

const email = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;

const SECTIONS: LegalSection[] = [
  {
    id: 'agreement',
    title: 'Our agreement',
    body: (
      <p>
        These terms are between you and {BUSINESS_NAME}, {BUSINESS_ADDRESS}. By creating an account or using Pampr, you accept them, along with our <Link href="/privacy">privacy policy</Link>.
      </p>
    ),
  },
  {
    id: 'adults-only',
    title: 'You must be 18 or over',
    body: <p>Pampr includes mature content. You must be at least 18, and old enough to view such content where you live. We may close any account that we believe belongs to someone younger.</p>,
  },
  {
    id: 'ai-characters',
    title: 'Companions are AI characters',
    body: (
      <>
        <p>Every companion is a fictional adult. Their photos and videos are made with AI. No real person is writing the replies, and any resemblance to a real person is unintended. AI replies can be wrong or unexpected.</p>
        <p>Nothing a companion says is medical, legal, financial or mental-health advice. If you’re in crisis in India, call Tele-MANAS on 14416, or 112 in an emergency.</p>
      </>
    ),
  },
  {
    id: 'your-account',
    title: 'Your account',
    body: <p>Give accurate details, keep your password private and don’t share your account. Tell us quickly if you think someone else is using it.</p>,
  },
  {
    id: 'free',
    title: 'What’s free',
    body: <p>You can see every companion’s profile and the photos on it, watch the first episode of each series and the videos in Discover, watch live rooms, and send a limited number of messages each day without paying. You may also be able to open a private photo or video to try. The limits are shown in the app and may change. A message counts only after a full reply arrives.</p>,
  },
  {
    id: 'premium',
    title: 'Premium',
    body: <p>Premium is a one-time payment for the time you choose: 7 days, 1 month or 3 months. It starts when your payment is confirmed, ends when that time is up, and never renews by itself. If you buy more while you have Premium, the time is added on. What’s included is shown before you pay. Chat with Premium is unlimited within fair use: each purchase covers a number of messages, shown before you pay, to use on any day. After that you have the free number a day until your time ends. A daily limit, far above normal use, stops bots. If a promo code lowers the number, we show that before you pay too.</p>,
  },
  {
    id: 'tokens',
    title: 'Tokens and private content',
    body: (
      <>
        <p>Each Premium purchase includes a number of tokens, and Premium members can buy more. We show the number and the price before you pay. If a promo code lowers the number, we show that too. Free accounts can’t buy tokens.</p>
        <p>Tokens open private content: sets of photos and videos from one companion, at the price shown on each. Once you open a set, you keep access to it while your account is open, also after Premium ends. If we have to remove something for legal or safety reasons, we give back the tokens you spent on it.</p>
        <p>Tokens don’t expire, but you can spend them only while you have Premium. They aren’t money: you can’t exchange them for cash, or pass them on to someone else.</p>
      </>
    ),
  },
  {
    id: 'live-rooms',
    title: 'Live rooms',
    body: <p>In a live room, a recorded video plays and an AI character answers some of the messages. Everyone in the room can read what you write, under the nickname you picked. Don’t share private details there. We may delete messages, and stop someone from writing, when they break these terms.</p>,
  },
  {
    id: 'refunds',
    title: 'Payments and refunds',
    body: (
      <>
        <p>Cashfree processes payments in Indian rupees. If you were charged and didn’t receive Premium or your tokens, write to {email} with the order details. We’ll add what you paid for or refund you.</p>
        <p>Premium time and tokens you’ve used are normally not refundable. This doesn’t limit any refund right the law gives you.</p>
      </>
    ),
  },
  {
    id: 'not-allowed',
    title: 'What isn’t allowed',
    body: (
      <ul>
        <li>Any sexual content involving someone under 18, including in role-play. We’ll close the account and may report it. If something looks wrong to you, use the report button on any photo, profile or chat.</li>
        <li>Anything illegal, or that threatens, harasses or exploits a real person.</li>
        <li>Copying, recording, reselling or publishing companions, photos or videos, including private content you opened.</li>
        <li>Attacking, overloading or reverse-engineering the service, or using bots on it.</li>
      </ul>
    ),
  },
  {
    id: 'content',
    title: 'Content and ownership',
    body: <p>Pampr and its characters, photos and videos belong to us or our licensors. You may view them in the app for personal use. What you write stays yours; you allow us to process it so we can run the service.</p>,
  },
  {
    id: 'ending',
    title: 'Closing an account',
    body: <p>You can ask us to close your account at any time. We may suspend or close an account that breaks these terms. Where it’s reasonable, we’ll tell you why.</p>,
  },
  {
    id: 'liability',
    title: 'Our responsibility to you',
    body: <p>We work to keep Pampr available, but we can’t promise it will never fail or that every reply will suit you. As far as the law allows, we aren’t liable for indirect losses, and our total liability is limited to what you paid us in the previous 12 months.</p>,
  },
  {
    id: 'law',
    title: 'Law and disputes',
    body: (
      <p>
        Indian law applies, and the courts in Bengaluru, Karnataka have jurisdiction. Please <Link href="/contact">contact us</Link> first; most problems can be solved with an email.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: <p>We may update these terms, and we’ll change the date at the top when we do. We’ll tell you about significant changes in the app or by email.</p>,
  },
];

export default function TermsPage() {
  return <LegalPage title="Terms of service" intro="The house rules, in plain language, so you can relax and enjoy yourself." updated="21 December 2026" sections={SECTIONS} />;
}
