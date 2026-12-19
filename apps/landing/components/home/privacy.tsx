import { Check } from 'lucide-react';
import Link from 'next/link';

// Only promises the product keeps today.
const PROMISES = [
  { title: 'Not for anyone else’s eyes', text: 'Your chats are never shown publicly or to other users.' },
  { title: 'Your pace, always', text: 'Say stop or change the subject, and they’re written to follow your lead.' },
  { title: 'Nothing renews behind your back', text: 'Every payment is one-time. There’s no subscription to cancel.' },
  { title: 'Adults only', text: 'You confirm you’re 18 or over. Every companion is a fictional adult.' },
];

export function Privacy() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="tone-dark section-y">
      <div className="shell grid gap-10 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 id="privacy-title" className="title-lg reveal">
            What happens here stays off everyone else’s screen
          </h2>
          <Link href="/privacy" className="inline-link mt-6 inline-flex min-h-11 items-center">
            Read how we handle your data
          </Link>
        </div>
        {/* One rounded group with hairlines, like a settings list on a phone. */}
        <ul className="self-center rounded-[1.75rem] bg-card px-5 sm:px-8">
          {PROMISES.map(({ title, text }) => (
            <li key={title} className="flex gap-4 border-b border-rule py-5 last:border-0 sm:py-7">
              <Check aria-hidden="true" strokeWidth={2} className="mt-1 size-5 shrink-0 text-[#ff5c7d]" />
              <div>
                <h3 className="title-sm">{title}</h3>
                <p className="mt-1.5 leading-relaxed">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
