'use client';

import type { LimitSettings } from '@pampr/contracts';
import { Minus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Checkout } from '@/components/premium/checkout';
import { useApp } from '@/components/providers';
import { PageTitle } from '@/components/ui';
import { comparison, formatDate } from '@/lib/plans';

export function Premium() {
  const { me, call } = useApp();
  const [limits, setLimits] = useState<LimitSettings | null>(null);
  useEffect(() => {
    call<LimitSettings>('/subscriptions/limits').then(setLimits).catch(() => undefined);
  }, [call]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pt-8 sm:px-8 md:pt-12">
      {me?.premium ? (
        <PageTitle sub={`Your Premium runs until ${formatDate(me.premium.until)}, and then stops by itself. Add more time whenever you like.`}>You’re Premium</PageTitle>
      ) : (
        <PageTitle sub="No limits on talking, nothing blurred, and they remember you. Pay once, for as long as you want it.">Don’t stop at hello</PageTitle>
      )}
      <div className="grid gap-12 lg:grid-cols-[1fr_24rem] lg:items-start lg:gap-16">
        <div className="lg:order-2">
          <Checkout />
        </div>
        <section aria-labelledby="compare" className="flex flex-col gap-4">
          <h2 id="compare" className="title-sm">
            What you get
          </h2>
          {!limits ? (
            <div className="wait h-80" />
          ) : (
            <>
              <table className="w-full text-left">
                <thead>
                  <tr className="text-sm">
                    <th className="sr-only">Feature</th>
                    <th className="w-[30%] py-3 pr-3 font-medium">Free</th>
                    <th className="w-[30%] py-3 font-medium text-fg">Premium</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison(limits).map((r) => (
                    <tr key={r.label} className="border-t border-rule align-top">
                      <th scope="row" className="py-4 pr-4 font-normal text-fg">
                        {r.label}
                      </th>
                      <td className="py-4 pr-3">
                        {r.free || (
                          <>
                            <Minus className="size-5" aria-hidden />
                            <span className="sr-only">Not included</span>
                          </>
                        )}
                      </td>
                      <td className="py-4 font-medium text-fg">{r.premium}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-sm">* Up to {limits.premiumDailyMessages} messages a day, so bots can’t spoil it for everyone.</p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
