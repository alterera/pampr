'use client';

import type { SearchResults } from '@pampr/contracts';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { count } from '@/lib/plans';
import { Modal } from './modal';
import { errorText, useApp } from './providers';
import { Avatar } from './ui';

/** Characters, series and private packs, while they type. */
export function SearchDialog({ onClose }: { onClose: () => void }) {
  const { call } = useApp();
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ q: string; results: SearchResults | null; error: string | null } | null>(null);
  const q = text.trim();

  useEffect(() => {
    if (!q) return;
    let gone = false;
    const t = setTimeout(() => {
      call<SearchResults>(`/search?q=${encodeURIComponent(q)}`)
        .then((results) => !gone && setFound({ q, results, error: null }))
        .catch((e: unknown) => !gone && setFound({ q, results: null, error: errorText(e) }));
    }, 250);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [call, q]);

  const r = q ? found?.results : null;
  const total = r ? r.companions.length + r.series.length + r.packs.length : 0;
  return (
    <Modal title="Search" onClose={onClose}>
      <div className="flex min-h-[60dvh] flex-col gap-5 sm:min-h-96">
        <label className="relative mr-12 block">
          <span className="sr-only">Search characters, series and private content</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2" aria-hidden />
          <input type="search" data-focus value={text} maxLength={60} onChange={(e) => setText(e.target.value)} placeholder="Name, city or title" className="field rounded-full pl-11" />
        </label>
        <p role="status" className={r && total ? 'sr-only' : 'text-center'}>
          {!q ? 'Find a character, a series or private content.' : found?.error ? found.error : found?.q !== q ? 'Searching' : total ? `${total} found` : `Nothing matches “${q}”.`}
        </p>
        {!!r?.companions.length && (
          <Group title="Characters">
            {r.companions.map((c) => (
              <Result key={c.id} href={`/c/${c.id}`} onClose={onClose} picture={<Avatar src={c.profilePhotoUrl} name={c.name} className="size-12" />} title={c.name} sub={`${c.age}, ${c.city}`} />
            ))}
          </Group>
        )}
        {!!r?.series.length && (
          <Group title="Shorts">
            {r.series.map((s) => (
              <Result key={s.id} href={`/shorts/${s.id}`} onClose={onClose} picture={<Cover src={s.coverUrl} />} title={s.title} sub={count(s.episodeCount, 'episode')} />
            ))}
          </Group>
        )}
        {!!r?.packs.length && (
          <Group title="Private content">
            {r.packs.map((p) => (
              <Result
                key={p.id}
                href={`/private/${p.id}`}
                onClose={onClose}
                picture={<Cover src={p.coverUrl} />}
                title={p.title}
                sub={`${p.companion.name}, ${p.owned ? 'yours' : count(p.priceTokens, 'token')}`}
              />
            ))}
          </Group>
        )}
      </div>
    </Modal>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="pb-1 text-sm font-medium">{title}</h2>
      <ul className="-mx-2 flex flex-col">{children}</ul>
    </section>
  );
}

function Result({ href, onClose, picture, title, sub }: { href: string; onClose: () => void; picture: ReactNode; title: string; sub: string }) {
  return (
    <li>
      <Link href={href} onClick={onClose} className="flex items-center gap-4 rounded-2xl p-2 transition-colors hover:bg-card">
        {picture}
        <span className="min-w-0">
          <span className="block truncate font-medium text-fg">{title}</span>
          <span className="block truncate text-sm">{sub}</span>
        </span>
      </Link>
    </li>
  );
}

const Cover = ({ src }: { src: string | null }) => (src ? <img src={src} alt="" className="h-14 w-10 shrink-0 rounded-lg object-cover" /> : <span className="h-14 w-10 shrink-0 rounded-lg bg-card" />);
