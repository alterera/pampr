import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, type LegalSection } from '@/components/legal-page';
import { BUSINESS_ADDRESS, BUSINESS_NAME, SUPPORT_EMAIL } from '@/lib/site';

// Describes what the app stores today (apps/api/prisma/schema.prisma). Update both together.
// A lawyer should review this text before launch.

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What Pampr collects, why, who processes it, and the choices you have.',
  alternates: { canonical: '/privacy' },
};

const email = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;

const SECTIONS: LegalSection[] = [
  {
    id: 'who-we-are',
    title: 'Who we are',
    body: (
      <p>
        In this policy, “we” means {BUSINESS_NAME}, based in {BUSINESS_ADDRESS}. It covers our website and app. For any privacy question, write to {email}.
      </p>
    ),
  },
  {
    id: 'what-we-collect',
    title: 'What we collect',
    body: (
      <ul>
        <li>
          <strong>Account details.</strong> Your email, your name if you give one, and your password in a scrambled (hashed) form. If you use Google, we receive your name, email, profile picture and sign-in tokens from Google.
        </li>
        <li>
          <strong>Your conversations.</strong> The messages you send and receive, short summaries that help your companion remember you, and the photos and videos companions send you and which ones you open.
        </li>
        <li>
          <strong>What you do in the app.</strong> Who you want to see, whether companions may write to you first, how much you use the chat, which episodes you’ve watched, and anything you report.
        </li>
        <li>
          <strong>Live rooms.</strong> The nickname you pick, and the messages you write there. Everyone in the room can read them, next to your nickname and never your email.
        </li>
        <li>
          <strong>Purchases.</strong> What you bought, when, the amount and the payment reference, and the tokens you received and spent. Our payment partner handles your card and UPI details; we don’t store them.
        </li>
        <li>
          <strong>Technical details.</strong> Your IP address, browser type and the times you signed in.
        </li>
        <li>
          <strong>Age confirmation.</strong> The time you confirmed that you’re 18 or over.
        </li>
      </ul>
    ),
  },
  {
    id: 'how-we-use-it',
    title: 'How we use it',
    body: (
      <>
        <ul>
          <li>To run your account and keep it secure.</li>
          <li>To write your companions’ replies, remember earlier chats, keep the photos they sent you in one place, and let a companion you’ve chatted with write to you first. You can turn that off in the app.</li>
          <li>To take payments, turn on Premium, add tokens, and fix payment problems.</li>
          <li>To run live rooms and keep them safe.</li>
          <li>To send confirmation and password-reset emails.</li>
          <li>To prevent abuse, and to meet our legal duties.</li>
        </ul>
        <p>Your private chats can include intimate details. We don’t sell them, show them publicly or share them with other users.</p>
      </>
    ),
  },
  {
    id: 'google-data',
    title: 'Data from Google',
    body: <p>We use your Google name, email and profile picture only to create your account and sign you in. We don’t read your Gmail, contacts or files, and we don’t use Google data for advertising.</p>,
  },
  {
    id: 'who-processes-it',
    title: 'Who processes it for us',
    body: (
      <>
        <p>These companies handle data so that Pampr can work:</p>
        <ul>
          <li>
            <strong>NanoGPT,</strong> and the AI models it connects to: your messages and recent chat history, to write each reply, and recent messages in a live room, to answer there.
          </li>
          <li>
            <strong>Cashfree:</strong> payments.
          </li>
          <li>
            <strong>Google:</strong> sign-in, if you choose it.
          </li>
          <li>
            <strong>Brevo:</strong> account emails.
          </li>
          <li>
            <strong>OVHcloud, Cloudflare and Vercel:</strong> hosting, file storage and delivery.
          </li>
        </ul>
        <p>Some of them process data outside India. We may also disclose data when the law requires it.</p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies',
    body: <p>We use a cookie to keep you signed in, and short-lived cookies to complete a Google sign-in. Our payment partner may set its own during checkout. We don’t use advertising cookies.</p>,
  },
  {
    id: 'how-long',
    title: 'How long we keep it',
    body: <p>We keep your account and chats while your account is open. If you ask us to delete your account, we delete or anonymise your personal data, except records we must keep, such as payment and tax records. Copies in backups are removed as those backups expire.</p>,
  },
  {
    id: 'your-choices',
    title: 'Your choices',
    body: (
      <>
        <p>You can ask for a copy of your data, correct it, withdraw your consent or have your account deleted. Email {email} from the address on your account.</p>
        <p>
          If you’re unhappy with our answer, contact our Grievance Officer through the <Link href="/contact">contact page</Link>. You may also have the right to complain to the Data Protection Board of India.
        </p>
      </>
    ),
  },
  {
    id: 'security',
    title: 'Security',
    body: <p>Connections are encrypted, passwords are hashed, and private media opens only through links that expire. No service can promise perfect security, so please use a strong password you don’t use elsewhere.</p>,
  },
  {
    id: 'adults-only',
    title: 'Adults only',
    body: <p>Pampr is for people aged 18 and over. If you believe someone under 18 has an account, tell us and we’ll remove it.</p>,
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: <p>When we change this policy, we’ll update the date at the top. If a change is significant, we’ll tell you in the app or by email.</p>,
  },
];

export default function PrivacyPage() {
  return <LegalPage title="Privacy policy" intro="You may tell your companion things you’ve told nobody else. Here is what happens to them." updated="21 December 2026" sections={SECTIONS} />;
}
