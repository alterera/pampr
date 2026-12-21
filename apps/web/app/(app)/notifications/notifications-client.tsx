'use client';

import type { NotificationView } from '@pampr/contracts';
import { Clapperboard, Crown, LockKeyhole, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { useApp } from '@/components/providers';
import { Empty, Notice, PageTitle } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ago } from '@/lib/time';

const ICON = { MESSAGE: MessageCircle, PREMIUM_ENDING: Crown, EPISODE: Clapperboard, PACK: LockKeyhole };

export function Notifications() {
  const { call, patchMe } = useApp();
  const { data, error } = useLoad<NotificationView[]>('/notifications');
  const news = !!data?.some((n) => n.isNew);

  // They have seen them now. The dots stay until the page is opened again.
  useEffect(() => {
    if (!news) return;
    call('/notifications/seen', { method: 'POST' })
      .then(() => patchMe({ notifications: 0 }))
      .catch(() => undefined);
  }, [news, call, patchMe]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-8 sm:px-8 md:pt-10">
      <PageTitle>Notifications</PageTitle>
      {error && <Notice>{error}</Notice>}
      {!data && !error && (
        <div className="flex flex-col gap-3" role="status" aria-label="Loading notifications">
          {[0, 1, 2].map((i) => (
            <div key={i} className="wait h-[4.75rem]" />
          ))}
        </div>
      )}
      {data?.length === 0 && <Empty title="All quiet">New messages, episodes and private content show up here.</Empty>}
      <ul className="-mx-3 flex flex-col">
        {data?.map((n) => {
          const Icon = ICON[n.kind];
          return (
            <li key={n.id}>
              <Link href={n.href} className="flex items-center gap-4 rounded-3xl px-3 py-3 transition-colors hover:bg-card">
                <span className="relative">
                  {n.imageUrl ? (
                    <img src={n.imageUrl} alt="" loading="lazy" className="size-14 rounded-full bg-ink-2 object-cover object-top" />
                  ) : (
                    <span className="block size-14 rounded-full bg-card" />
                  )}
                  <span className={`absolute grid place-items-center rounded-full text-white ${n.imageUrl ? '-bottom-0.5 -right-0.5 size-6 border-2 border-ink bg-red' : 'inset-0'}`}>
                    <Icon className={n.imageUrl ? 'size-3' : 'size-6'} strokeWidth={2.2} aria-hidden />
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-fg">{n.title}</span>
                  <span className="block truncate">{n.text}</span>
                </span>
                <time dateTime={n.at} className="shrink-0 text-sm">
                  {ago(n.at)}
                </time>
                {n.isNew && <span className="size-2.5 shrink-0 rounded-full bg-red" role="img" aria-label="New" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
