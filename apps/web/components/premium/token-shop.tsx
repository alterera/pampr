'use client';

import type { MyTokens, TokenPack } from '@pampr/contracts';
import { Coins } from 'lucide-react';
import { useState } from 'react';
import { count, formatDate, inr, STATEMENT_DESCRIPTOR } from '@/lib/plans';
import { siteHref } from '@/lib/site';
import { Modal } from '../modal';
import { useApp } from '../providers';
import { Notice } from '../ui';
import { useLoad } from '../use-load';
import { usePayment, type PayNotice, type PaymentOrder } from './use-payment';

/** Extra tokens for Premium members: one-time payments, prices from the server. */
export function TokenShop({ packs, onBought, onPaying }: { packs: TokenPack[] | null; onBought?: () => void; onPaying?: (paying: boolean) => void }) {
  const { call, refreshMe, toast } = useApp();
  const pay = usePayment(onPaying);
  const [buying, setBuying] = useState<string | null>(null);
  const [notice, setNotice] = useState<PayNotice | null>(null);

  async function buy(pack: TokenPack) {
    setBuying(pack.id);
    setNotice(null);
    const problem = await pay(() => call<PaymentOrder>('/tokens/checkout', { body: { packId: pack.id } }));
    setBuying(null);
    if (problem) return setNotice(problem);
    const fresh = await refreshMe();
    toast(`${count(pack.tokens, 'token')} added.${fresh ? ` You have ${fresh.tokens.toLocaleString('en-IN')}.` : ''}`);
    onBought?.();
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-2.5">
        {!packs && [0, 1, 2].map((i) => <li key={i} className="wait h-16" />)}
        {packs?.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              disabled={!!buying}
              aria-busy={buying === p.id || undefined}
              onClick={() => void buy(p)}
              className="flex min-h-16 w-full cursor-pointer items-center gap-4 rounded-3xl bg-card px-4 py-3 text-left transition-colors hover:bg-white/10"
            >
              <Coins className="size-6 shrink-0 text-warn" strokeWidth={1.8} aria-hidden />
              <span className="flex-1 text-[1.0625rem] font-medium text-fg">{count(p.tokens, 'token')}</span>
              <span className="btn glass-red text-white">{buying === p.id ? 'One moment' : inr(p.priceInr)}</span>
            </button>
          </li>
        ))}
      </ul>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <p className="text-sm">
        One payment, never renewing, shown as {STATEMENT_DESCRIPTOR} on your statement. Tokens don’t expire, and you can spend them while you have Premium. See the{' '}
        <a href={siteHref('/terms')} target="_blank" rel="noreferrer" className="inline-link">
          terms
        </a>
        .
      </p>
    </div>
  );
}

/** Opens when someone is short of tokens, so they can carry on from where they were. */
export function TokenSheet({ reason, onClose }: { reason?: string; onClose: () => void }) {
  const { me } = useApp();
  const { data, error } = useLoad<MyTokens>('/tokens');
  // The payment window is part of the page, and an open dialog would block it.
  const [paying, setPaying] = useState(false);
  return (
    <Modal title="Tokens" onClose={onClose} hidden={paying}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2 pr-10">
          <h2 className="display-light text-[1.75rem]">{reason ?? 'Get more tokens'}</h2>
          <p>You have {count(me?.tokens ?? 0, 'token')}. They open private content for good.</p>
        </header>
        {error ? <Notice>{error}</Notice> : <TokenShop packs={data?.packs ?? null} onBought={onClose} onPaying={setPaying} />}
      </div>
    </Modal>
  );
}

/** The balance, more tokens, and where they went. */
export function TokenPage() {
  const { me } = useApp();
  const { data, error, reload } = useLoad<MyTokens>('/tokens');
  return (
    <section id="tokens" aria-labelledby="tokens-title" className="grid scroll-mt-24 gap-10 border-t border-rule pt-10 lg:grid-cols-[1fr_24rem] lg:gap-16">
      <div className="flex flex-col gap-4 lg:order-2">
        <h2 className="title-sm">Get more tokens</h2>
        {me?.premium ? <TokenShop packs={data?.packs ?? null} onBought={reload} /> : <p>Tokens come with Premium. Once you have it, you can also buy more here.</p>}
      </div>
      <div className="flex flex-col gap-4">
        <h2 id="tokens-title" className="title-sm">
          Your tokens
        </h2>
        <p className="display-light flex items-center gap-3 text-[2.5rem] tabular-nums">
          <Coins className="size-8 text-warn" strokeWidth={1.6} aria-hidden /> {(me?.tokens ?? 0).toLocaleString('en-IN')}
        </p>
        {!me?.premium && (me?.tokens ?? 0) > 0 && <p>They’re yours to keep. You can spend them again as soon as you have Premium.</p>}
        {error && <Notice>{error}</Notice>}
        {data?.history.length === 0 && <p>Nothing here yet. Every plan comes with tokens, and each one you get or spend is listed here.</p>}
        <ul className="flex flex-col">
          {data?.history.map((h) => (
            <li key={h.id} className="flex items-baseline justify-between gap-4 border-t border-rule py-3">
              <span className="min-w-0">
                <span className="block text-fg">{h.note}</span>
                <span className="text-sm">{formatDate(h.createdAt)}</span>
              </span>
              <span className={`shrink-0 font-medium tabular-nums ${h.amount > 0 ? 'text-ok' : 'text-fg'}`}>
                {h.amount > 0 ? '+' : '−'}
                {Math.abs(h.amount).toLocaleString('en-IN')}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
