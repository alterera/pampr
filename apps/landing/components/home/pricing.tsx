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
    <section id="pricing" aria-labelledby="pricing-title" className="section-y">
      <div className="shell">
        <div className="max-w-2xl">
          <h2 id="pricing-title" className="title-lg reveal">
            Treat yourself a little, or a lot
          </h2>
          <p className="reveal mt-5 text-lg leading-relaxed">Joining and looking around is free. Pay in rupees when you want more.</p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col rounded-[2rem] border border-blush/15 bg-wine-900/70 p-6 sm:p-10">
            <h3 className="font-display text-3xl text-cream">Credits</h3>
            <p className="mt-3 leading-relaxed">Spend them on messages and private photos. They don’t expire.</p>
            {packs.length > 0 && (
              <ul className="mb-8 mt-7 flex flex-col">
                {packs.map((p) => (
                  <li key={p.id} className="flex min-h-14 items-center justify-between gap-4 border-b border-blush/12 text-lg last:border-0">
                    <span className="tabular-nums">{p.totalCredits.toLocaleString('en-IN')} credits</span>
                    <span className="font-semibold tabular-nums text-cream">{inr(p.priceInr)}</span>
                  </li>
                ))}
              </ul>
            )}
            <ButtonLink href={appHref('/signin')} variant="line" className={`w-full ${packs.length ? 'mt-auto' : 'mt-8'}`}>
              Start with credits
            </ButtonLink>
          </div>

          <div className="relative isolate flex flex-col overflow-clip rounded-[2rem] bg-[radial-gradient(120%_90%_at_90%_0%,#b03048,#7a1a35_55%,#4d1027)] p-6 sm:p-10">
            <h3 className="font-display text-3xl text-cream">Premium</h3>
            {best ? (
              <>
                <p className="mt-5 flex flex-wrap items-baseline gap-x-2 text-cream">
                  <span className="text-lg">from</span>
                  <span className="text-5xl font-semibold tabular-nums tracking-tight">{inr(best.perMonthInr)}</span>
                  <span className="text-lg">a month</span>
                </p>
                <p className="mt-2 text-cream">
                  {inr(best.priceInr)} paid once for {best.label.toLowerCase()}. Shorter plans available.
                </p>
              </>
            ) : (
              <p className="mt-3 leading-relaxed text-cream">See current plans in the app.</p>
            )}
            <ul className="mb-9 mt-8 flex flex-col gap-4">
              {premium.map((b) => (
                <li key={b} className="flex gap-3 text-lg leading-snug text-cream">
                  <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-champagne" />
                  {b}
                </li>
              ))}
            </ul>
            <a href={appHref('/signin')} className="mt-auto inline-flex min-h-12 items-center justify-center rounded-full bg-cream px-7 font-semibold text-wine-900 transition-[background-color,scale] duration-200 hover:bg-white active:scale-[0.98]">
              Go Premium
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
