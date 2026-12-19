'use client';

import type { InboxItem } from '@pampr/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { errorText, useApp } from '@/components/providers';
import { Avatar, ButtonLink, Empty, Notice, PageTitle } from '@/components/ui';
import { ago } from '@/lib/time';

export function Chats() {
  const { call, me } = useApp();
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Again whenever the unread count changes: someone wrote.
  useEffect(() => {
    call<InboxItem[]>('/chat')
      .then((list) => {
        setItems(list);
        setError(null);
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [call, me?.unread]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-8 sm:px-8 md:pt-12">
      <PageTitle>Chats</PageTitle>
      {error && <Notice>{error}</Notice>}
      {!items && !error && (
        <div className="flex flex-col gap-3" role="status" aria-label="Loading chats">
          {[0, 1, 2].map((i) => (
            <div key={i} className="wait h-[4.75rem]" />
          ))}
        </div>
      )}
      {items?.length === 0 && (
        <Empty title="Nobody’s waiting yet" action={<ButtonLink href="/explore">Say hello to someone</ButtonLink>}>
          Your conversations will be here, with the latest on top.
        </Empty>
      )}
      <ul className="-mx-3 flex flex-col">
        {items?.map(({ companion, unread, lastMessage }) => {
          const media = lastMessage.mediaType === 'VIDEO' ? 'Sent a video' : 'Sent a photo';
          return (
            <li key={companion.id}>
              <Link href={`/c/${companion.id}/chat`} className="flex items-center gap-4 rounded-3xl px-3 py-3 transition-colors hover:bg-card">
                <Avatar src={companion.profilePhotoUrl} name={companion.name} className="size-14" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[1.0625rem] font-medium text-fg">{companion.name}</span>
                    <time dateTime={lastMessage.createdAt} className="shrink-0 text-sm">
                      {ago(lastMessage.createdAt)}
                    </time>
                  </span>
                  <span className={`block truncate ${unread ? 'font-medium text-fg' : ''}`}>
                    {lastMessage.fromMe && 'You: '}
                    {lastMessage.content || media}
                  </span>
                </span>
                {unread > 0 && (
                  <span className="grid h-6 min-w-6 place-items-center rounded-full bg-red px-1.5 text-xs font-semibold text-white">
                    {unread}
                    <span className="sr-only"> unread</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
