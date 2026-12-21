'use client';

import type { PackPage, PackUnlockResult } from '@pampr/contracts';
import { ArrowLeft, Coins, LockKeyhole, MessageCircle, Play } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { MediaViewer } from '@/components/media';
import { Modal } from '@/components/modal';
import { Counts } from '@/components/product-cards';
import { useApp } from '@/components/providers';
import { AiTag, Avatar, Button, ButtonLink, Empty, FullPageSpinner } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ApiError } from '@/lib/api';
import { count } from '@/lib/plans';
import { length } from '@/lib/time';

/** One pack: blurred with a price, or open for good. */
export function PackView() {
  const { id } = useParams<{ id: string }>();
  const { me, call, patchMe, openPremium, openTokens, handleError, toast } = useApp();
  const { data: p, error, setData, reload } = useLoad<PackPage>(`/packs/${id}`);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const total = p?.items.length ?? 0;
  const step = useCallback((by: 1 | -1) => setViewing((i) => (i === null ? i : (i + by + total) % total)), [total]);

  if (!p)
    return error ? (
      <Empty page title="This pack isn’t here" action={<ButtonLink href="/private">All private content</ButtonLink>}>
        {error}
      </Empty>
    ) : (
      <FullPageSpinner />
    );

  const tokens = me?.tokens ?? 0;
  const short = p.priceTokens - tokens;
  function start() {
    if (!me?.premium) return openPremium(`Open ${p!.companion.name}’s private content. Tokens come with every plan.`);
    if (short > 0) return openTokens(`You need ${count(short, 'more token', 'more tokens')} for this`);
    setAsking(true);
  }
  async function unlock() {
    setBusy(true);
    try {
      const r = await call<PackUnlockResult>(`/packs/${id}/unlock`, { body: { price: p!.priceTokens } });
      setData(r.pack);
      patchMe({ tokens: r.tokens });
      toast('It’s yours. You’ll also find it in your collection.');
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NOT_ENOUGH_TOKENS') openTokens('You need more tokens for this');
      else handleError(e);
      if (e instanceof ApiError && e.code === 'PRICE_CHANGED') reload();
    }
    setBusy(false);
    setAsking(false);
  }

  const item = viewing === null ? null : p.items[viewing];
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 pt-3 sm:px-8 md:pt-6">
      <Link href="/private" className="-ml-1 flex min-h-11 w-fit items-center gap-2 pr-3 font-medium text-fg">
        <ArrowLeft className="size-5" aria-hidden /> All private content
      </Link>
      <section className="flex flex-col gap-5">
        <Link href={`/c/${p.companion.id}`} className="flex w-fit items-center gap-2.5 font-medium text-fg">
          <Avatar src={p.companion.profilePhotoUrl} name={p.companion.name} /> {p.companion.name} <AiTag />
        </Link>
        <h1 className="display-light text-[2.25rem] sm:text-[3rem]">{p.title}</h1>
        {p.description && <p className="max-w-prose text-lg leading-relaxed text-fg">{p.description}</p>}
        <Counts photos={p.photos} videos={p.videos} className="text-base text-fg" />
        <div className="flex flex-wrap items-center gap-2">
          {!p.owned && (
            <Button onClick={start} className="min-h-13 px-6 text-base">
              <LockKeyhole className="size-5" aria-hidden /> Unlock for {count(p.priceTokens, 'token')}
            </Button>
          )}
          <ButtonLink href={`/c/${p.companion.id}/chat`} variant="plain" className="min-h-13">
            <MessageCircle className="size-5" aria-hidden /> Chat with {p.companion.name}
          </ButtonLink>
        </div>
        {!p.owned && (
          <p className="text-sm">
            {me?.premium
              ? `You have ${count(tokens, 'token')}. Once it’s open, it stays yours, also after Premium ends.`
              : 'Tokens come with every Premium plan. Once it’s open, it stays yours, also after Premium ends.'}
          </p>
        )}
      </section>

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {p.items.map((it, i) => (
          <li key={it.id}>
            <button
              type="button"
              onClick={() => (p.owned ? setViewing(i) : start())}
              aria-label={`${p.owned ? 'Open' : 'Unlock'} ${it.type === 'VIDEO' ? 'video' : 'photo'} ${i + 1}${it.caption ? `: ${it.caption}` : ''}`}
              className="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-[1.4rem] bg-card"
            >
              {it.previewUrl && (
                <img src={it.previewUrl} alt="" loading="lazy" className={`size-full object-cover transition-transform duration-500 ease-cut ${p.owned ? 'group-hover:scale-[1.04]' : 'scale-110'}`} />
              )}
              {(!p.owned || it.type === 'VIDEO') && (
                <span className="absolute inset-0 grid place-items-center text-white">
                  {p.owned ? <Play className="size-8 fill-current drop-shadow" aria-hidden /> : <LockKeyhole className="size-7 drop-shadow" aria-hidden />}
                </span>
              )}
              {it.type === 'VIDEO' && (
                <span className="absolute bottom-2 right-2 rounded-md bg-ink/80 px-1.5 py-0.5 text-xs tabular-nums text-white">{it.seconds === null ? 'Video' : length(it.seconds)}</span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {asking && (
        <Modal title="Unlock this pack?" onClose={() => setAsking(false)}>
          <div className="flex flex-col gap-5">
            <h2 className="title-sm pr-12">Unlock {p.title}?</h2>
            <dl className="flex flex-col">
              {[
                ['You have', tokens],
                ['This costs', p.priceTokens],
                ['Left after', tokens - p.priceTokens],
              ].map(([label, n]) => (
                <div key={label} className="flex justify-between border-t border-rule py-3 text-fg">
                  <dt>{label}</dt>
                  <dd className="flex items-center gap-1.5 font-medium tabular-nums">
                    <Coins className="size-4 text-warn" aria-hidden /> {n.toLocaleString('en-IN')}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-sm">It opens right away and stays yours, so tokens spent on it can’t be given back.</p>
            <Button busy={busy} onClick={() => void unlock()} className="min-h-13 text-base">
              Unlock
            </Button>
          </div>
        </Modal>
      )}
      {item && (
        <MediaViewer
          key={item.id}
          media={item}
          from={p.companion}
          file={{ id: item.fileId, renew: () => call<PackPage>(`/packs/${id}`).then((fresh) => fresh.items.find((x) => x.id === item.id)?.url ?? null) }}
          onStep={total > 1 ? step : undefined}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
