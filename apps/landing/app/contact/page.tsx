import type { Metadata } from 'next';
import { PageIntro } from '@/components/page-intro';
import { BUSINESS_ADDRESS, BUSINESS_NAME, SUPPORT_EMAIL } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Contact and grievance',
  description: 'Get help with your Pampr account or a payment, or raise a grievance.',
  alternates: { canonical: '/contact' },
};

const mail = (subject: string) => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;

const TOPICS = [
  { title: 'Account and sign-in', text: 'You can’t get in, want a copy of your data, or want your account deleted.', subject: 'Account help' },
  { title: 'Payments and credits', text: 'Tell us the date, the amount and your order ID if you have it.', subject: 'Payment help' },
  { title: 'Report something', text: 'Content that shouldn’t be here, or a companion that crossed a line.', subject: 'Report' },
];

export default function ContactPage() {
  return (
    <>
      <PageIntro title="Tell us what you need">
        <p>
          Write to{' '}
          <a href={mail('Help')} className="text-cream underline decoration-champagne/60 underline-offset-4 hover:decoration-champagne">
            {SUPPORT_EMAIL}
          </a>{' '}
          from the email on your account, so we can find you quickly.
        </p>
      </PageIntro>
      <div className="shell pb-24 sm:pb-32">
        <ul className="grid gap-5 lg:grid-cols-3">
          {TOPICS.map((t) => (
            <li key={t.title}>
              <a href={mail(t.subject)} className="flex h-full flex-col rounded-[2rem] border border-blush/15 bg-wine-900/70 p-7 transition-colors hover:border-champagne/60 hover:bg-wine-800 sm:p-8">
                <h2 className="font-display text-2xl text-cream">{t.title}</h2>
                <p className="mb-8 mt-3 leading-relaxed">{t.text}</p>
                <span className="mt-auto font-semibold text-champagne">Email us</span>
              </a>
            </li>
          ))}
        </ul>

        <section aria-labelledby="grievance-title" className="mt-20 grid gap-8 border-t border-blush/15 pt-14 sm:mt-28 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <h2 id="grievance-title" className="title-lg">
            Grievances
          </h2>
          <div>
            <p className="max-w-2xl text-lg leading-relaxed">
              If something hasn’t been put right, write to our Grievance Officer with “Grievance” in the subject line, as provided for under India’s Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.
            </p>
            <dl className="mt-8 grid gap-6 sm:grid-cols-2">
              <div>
                <dt className="text-dusk">Grievance Officer</dt>
                <dd className="mt-1 text-lg text-cream">To be announced</dd>
              </div>
              <div>
                <dt className="text-dusk">Email</dt>
                <dd className="text-lg text-cream">
                  <a href={mail('Grievance')} className="inline-flex min-h-11 items-center underline decoration-champagne/60 underline-offset-4">
                    {SUPPORT_EMAIL}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-dusk">Business</dt>
                <dd className="mt-1 text-lg text-cream">{BUSINESS_NAME}</dd>
              </div>
              <div>
                <dt className="text-dusk">Address</dt>
                <dd className="mt-1 text-lg text-cream">{BUSINESS_ADDRESS}</dd>
              </div>
            </dl>
          </div>
        </section>
      </div>
    </>
  );
}
