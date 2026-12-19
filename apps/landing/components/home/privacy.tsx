import Link from 'next/link';

// Only promises the product keeps today.
const PROMISES = [
  { title: 'Not for anyone else’s eyes', text: 'Your chats are never shown publicly or to other users.' },
  { title: 'Your pace, always', text: 'Say stop or change the subject, and she’s written to follow your lead.' },
  { title: 'Nothing renews behind your back', text: 'Every payment is one-time. There’s no subscription to cancel.' },
  { title: 'Adults only', text: 'You confirm you’re 18 or over. Every companion is a fictional adult.' },
];

export function Privacy() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="tone-dark section-y">
      <div className="shell">
        <h2 id="privacy-title" className="title-lg reveal max-w-[15ch]">
          What happens here stays off everyone else’s screen
        </h2>
        <ul className="mt-14 grid border-l border-t border-rule sm:grid-cols-2">
          {PROMISES.map(({ title, text }) => (
            <li key={title} className="border-b border-r border-rule p-6 sm:p-10">
              <h3 className="title-sm">{title}</h3>
              <p className="mt-4 max-w-sm text-lg leading-relaxed">{text}</p>
            </li>
          ))}
        </ul>
        <Link href="/privacy" className="inline-link mt-8 inline-flex min-h-11 items-center font-semibold">
          Read how we handle your data
        </Link>
      </div>
    </section>
  );
}
