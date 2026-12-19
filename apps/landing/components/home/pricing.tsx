import { Check } from 'lucide-react';
import { getPrices, inr } from '@/lib/prices';
import { appHref } from '@/lib/site';
import { ButtonLink } from '../ui';
import { Flower } from './flower';

export async function Pricing() {
  const { packs, plans } = await getPrices();
  const best = plans[0];
  const premium = [
    'Unlimited text chat',
    best?.monthlyCredits ? `${best.monthlyCredits} credits every month` : 'Credits every month',
    'Photo and video unlocks in chat, every month',
    'Paid once. Never renews by itself',
  ];

  return (
    <section id="pricing" aria-labelledby="pricing-title" className="tone-light section-y">
      <div className="shell">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <h2 id="pricing-title" className="title-lg reveal">
            Treat yourself a little, or a lot
          </h2>
          <p className="reveal max-w-sm leading-relaxed sm:text-lg sm:leading-relaxed">Joining and looking around is free. Pay in rupees when you want more.</p>
        </div>

        <div className="mt-10 grid gap-4 sm:mt-14 lg:grid-cols-2 lg:gap-6">
          <div className="flex flex-col rounded-[2rem] bg-card p-6 sm:p-10">
            <h3 className="display-light text-3xl sm:text-4xl">Credits</h3>
            <p className="mt-3 leading-relaxed sm:text-lg sm:leading-relaxed">Spend them on messages and private photos. They don’t expire.</p>
            {packs.length > 0 && (
              <ul className="mb-8 mt-6">
                {packs.map((p) => (
                  <li key={p.id} className="flex min-h-14 items-center justify-between gap-4 border-b border-rule last:border-0 sm:text-lg">
                    <span className="tabular-nums">{p.totalCredits.toLocaleString('en-IN')} credits</span>
                    <span className="text-lg font-medium tabular-nums text-fg">{inr(p.priceInr)}</span>
                  </li>
                ))}
              </ul>
            )}
            <ButtonLink href={appHref('/signin')} variant="glass" className={`w-full ${packs.length ? 'mt-auto' : 'mt-8'}`}>
              Start with credits
            </ButtonLink>
          </div>

          <div className="tone-dark relative isolate flex flex-col overflow-clip rounded-[2rem] p-6 sm:p-10">
            <div aria-hidden="true" className="bloom-on-view absolute -right-12 -top-24 -z-10 h-[26rem] opacity-80 sm:-right-6 sm:-top-28 sm:h-[38rem]">
              <Flower kind="rose" id="premium-rose" open />
            </div>
            <h3 className="display-light text-3xl sm:text-4xl">Premium</h3>
            {best ? (
              <>
                <p className="mt-24 flex flex-wrap items-baseline gap-x-2.5 text-fg sm:mt-28 sm:text-lg">
                  from <span className="display-light text-6xl tabular-nums sm:text-7xl">{inr(best.perMonthInr)}</span> a month
                </p>
                <p className="mt-2">
                  {inr(best.priceInr)} paid once for {best.label.toLowerCase()}. Shorter plans available.
                </p>
              </>
            ) : (
              <p className="mt-4 text-lg leading-relaxed">See current plans in the app.</p>
            )}
            <ul className="mb-8 mt-6 flex flex-col gap-3">
              {premium.map((b) => (
                <li key={b} className="flex gap-3 leading-snug text-fg sm:text-lg sm:leading-snug">
                  <Check aria-hidden="true" strokeWidth={2} className="mt-0.5 size-5 shrink-0 text-[#ff5c7d]" />
                  {b}
                </li>
              ))}
            </ul>
            <ButtonLink href={appHref('/signin')} className="mt-auto w-full">
              Go Premium
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
