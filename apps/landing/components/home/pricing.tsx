import { Check } from 'lucide-react';
import { getPrices, inr } from '@/lib/prices';
import { appHref } from '@/lib/site';
import { ButtonLink } from '../ui';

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
          <h2 id="pricing-title" className="title-lg reveal max-w-[11ch]">
            Treat yourself a little, or a lot
          </h2>
          <p className="reveal max-w-sm text-lg leading-relaxed">Joining and looking around is free. Pay in rupees when you want more.</p>
        </div>

        <div className="mt-14 grid lg:grid-cols-2">
          <div className="flex flex-col border-2 border-fg p-6 sm:p-10 lg:border-r-0">
            <h3 className="title-sm !text-4xl">Credits</h3>
            <p className="mt-4 text-lg leading-relaxed">Spend them on messages and private photos. They don’t expire.</p>
            {packs.length > 0 && (
              <ul className="mb-10 mt-8 border-t border-rule">
                {packs.map((p) => (
                  <li key={p.id} className="flex min-h-15 items-center justify-between gap-4 border-b border-rule text-lg">
                    <span className="tabular-nums">{p.totalCredits.toLocaleString('en-IN')} credits</span>
                    <span className="text-xl font-bold tabular-nums text-fg">{inr(p.priceInr)}</span>
                  </li>
                ))}
              </ul>
            )}
            <ButtonLink href={appHref('/signin')} variant="line" className={`w-full ${packs.length ? 'mt-auto' : 'mt-8'}`}>
              Start with credits
            </ButtonLink>
          </div>

          <div className="tone-dark flex flex-col p-6 sm:p-10">
            <h3 className="title-sm !text-4xl">Premium</h3>
            {best ? (
              <>
                <p className="mt-6 flex flex-wrap items-baseline gap-x-3 text-lg text-fg">
                  from <span className="display text-7xl tabular-nums sm:text-8xl">{inr(best.perMonthInr)}</span> a month
                </p>
                <p className="mt-4">
                  {inr(best.priceInr)} paid once for {best.label.toLowerCase()}. Shorter plans available.
                </p>
              </>
            ) : (
              <p className="mt-4 text-lg leading-relaxed">See current plans in the app.</p>
            )}
            <ul className="mb-10 mt-8 flex flex-col gap-4">
              {premium.map((b) => (
                <li key={b} className="flex gap-3 text-lg leading-snug text-fg">
                  <Check aria-hidden="true" strokeWidth={3} className="mt-0.5 size-5 shrink-0 text-red" />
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
