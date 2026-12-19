import { EyeOff, HeartHandshake, ReceiptIndianRupee, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

// Only promises the product keeps today.
const PROMISES = [
  { icon: EyeOff, title: 'Not for anyone else’s eyes', text: 'Your chats are never shown publicly or to other users.' },
  { icon: HeartHandshake, title: 'Your pace, always', text: 'Say stop or change the subject, and she’s written to follow your lead.' },
  { icon: ReceiptIndianRupee, title: 'Nothing renews behind your back', text: 'Every payment is one-time. There’s no subscription to cancel.' },
  { icon: ShieldCheck, title: 'Adults only', text: 'You confirm you’re 18 or over. Every companion is a fictional adult.' },
];

export function Privacy() {
  return (
    <section aria-labelledby="privacy-title" className="section-y">
      <div className="shell">
        <div className="rounded-[2rem] border border-blush/12 bg-wine-950/60 px-6 py-12 sm:px-12 sm:py-16 lg:px-16 lg:py-20">
          <h2 id="privacy-title" className="title-lg reveal max-w-2xl">
            What happens here stays off everyone else’s screen
          </h2>
          <ul className="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2">
            {PROMISES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="reveal flex gap-5">
                <Icon aria-hidden="true" strokeWidth={1.5} className="mt-1 size-7 shrink-0 text-champagne" />
                <div>
                  <h3 className="text-xl font-semibold text-cream">{title}</h3>
                  <p className="mt-2 leading-relaxed">{text}</p>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/privacy" className="mt-10 inline-flex min-h-11 items-center text-cream underline decoration-champagne/60 underline-offset-4 hover:decoration-champagne">
            Read how we handle your data
          </Link>
        </div>
      </div>
    </section>
  );
}
