import { Check } from 'lucide-react';
import { getPrices, inr } from '@/lib/prices';
import { appHref } from '@/lib/site';
import { ButtonLink } from '../ui';
import { Flower } from './flower';

const PREMIUM = ['Unlimited chat*', 'Every photo and video they send you', 'Every episode of every series', 'Tokens for private content, with each plan', 'They remember you for the long run'];

function Benefits({ items, accent }: { items: string[]; accent?: boolean }) {
  return (
    <ul className="my-8 flex flex-col gap-3">
      {items.map((b) => (
        <li key={b} className="flex gap-3 leading-snug text-fg sm:text-lg sm:leading-snug">
          <Check aria-hidden="true" strokeWidth={2} className={`mt-0.5 size-5 shrink-0 ${accent ? 'text-[#ff5c7d]' : ''}`} />
          {b}
        </li>
      ))}
    </ul>
  );
}

export async function Pricing() {
  const { plans, limits } = await getPrices();
  const free = [
    limits ? `${limits.freeFirstDayMessages} messages on your first day, then ${limits.freeDailyMessages} a day` : 'Messages every day',
    'Every companion, their story and their open photos',
    'The first episode of every series',
    'They remember your basics',
    ...(!limits || limits.freeMediaTrial ? ['A private photo to try'] : []),
  ];

  const included = plans.filter((p) => p.messages).map((p) => `${p.messages!.toLocaleString('en-IN')} messages in ${p.label}`);

  return (
    <section id="pricing" aria-labelledby="pricing-title" className="tone-light section-y">
      <div className="shell">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <h2 id="pricing-title" className="title-lg reveal">
            Treat yourself a little, or a lot
          </h2>
          <p className="reveal max-w-sm leading-relaxed sm:text-lg sm:leading-relaxed">Start for free. Pay once, in rupees, when you don’t want to stop.</p>
        </div>

        <div className="mt-10 grid gap-4 sm:mt-14 lg:grid-cols-[1fr_1.35fr] lg:gap-6">
          <div className="flex flex-col rounded-[2rem] bg-card p-6 sm:p-10">
            <h3 className="display-light text-3xl sm:text-4xl">Free</h3>
            <p className="mt-3 leading-relaxed sm:text-lg sm:leading-relaxed">Enough to find out who you can’t stop thinking about.</p>
            <Benefits items={free} />
            <ButtonLink href={appHref('/signin')} variant="glass" className="mt-auto w-full">
              Start for free
            </ButtonLink>
          </div>

          <div className="tone-dark relative isolate flex flex-col overflow-clip rounded-[2rem] p-6 sm:p-10">
            <div aria-hidden="true" className="bloom-on-view absolute -right-16 -top-28 -z-10 h-[24rem] opacity-80 sm:-right-6 sm:-top-32 sm:h-[34rem]">
              <Flower kind="rose" id="premium-rose" open />
            </div>
            <h3 className="display-light text-3xl sm:text-4xl">Premium</h3>
            <p className="mt-3 max-w-[15rem] leading-relaxed sm:max-w-xs sm:text-lg sm:leading-relaxed">Long talks every day, and everything they send you.</p>
            <Benefits items={PREMIUM} accent />
            {plans.length > 0 ? (
              <ul className="mb-6 mt-auto grid gap-2 sm:grid-cols-3 sm:gap-3">
                {plans.map((p) => (
                  <li key={p.code} className={`flex items-center justify-between gap-3 rounded-3xl p-4 sm:flex-col sm:items-start sm:p-5 ${p.badge ? 'bg-white/15' : 'bg-ink/70'}`}>
                    <span>
                      <span className="block text-fg">{p.label}</span>
                      {p.badge && <span className="text-sm text-[#ffb3c1]">{p.badge}</span>}
                    </span>
                    <span className="text-right sm:mt-auto sm:text-left">
                      <span className="display-light block text-3xl tabular-nums text-fg">{inr(p.priceInr)}</span>
                      <span className="text-sm">{inr(p.perDayInr)} a day</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-6 mt-auto text-lg leading-relaxed">For 7 days, 1 month or 3 months. See today’s prices in the app.</p>
            )}
            <ButtonLink href={appHref('/signin?next=/pricing')} className="w-full">
              Go Premium
            </ButtonLink>
            <p className="mt-4 text-sm leading-relaxed">You pay once, and it never renews by itself. *Fair use: {included.length ? `up to ${included.join(', ')}, on any days you like` : 'the number of messages in each plan is shown before you pay'}.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
