'use client';

import type { AdminCompanion, AdminPack } from '@pampr/contracts';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Button, Empty, Notice, PageTitle, Toggle } from '@/components/ui';
import { count } from '@/lib/plans';
import { length } from '@/lib/time';
import type { Place } from './place';
import { CompanionSelect, ItemRow, Movers, Thumb, UploadButton, useRows } from './product-ui';
import { TitleInput } from './series';
import { Badge, Card, ConfirmButton, errMsg, Field, ghost, input, SaveBar } from './ui';

/** Admin → Private content: packs of one character's photos and long videos, sold for tokens. */
export function Packs({ companions, who, go }: { companions: AdminCompanion[] | null; who?: string; go: (p: Place) => void }) {
  const list = useRows<AdminPack>('/admin/packs', 'packs');
  if (list.error && !list.rows) return <Notice>{list.error}</Notice>;
  if (!list.rows || !companions) return <div className="wait h-64" />;

  const open = list.rows.find((p) => p.id === who);
  if (who === 'new' || open)
    return (
      <>
        <button type="button" className={`${ghost} w-fit`} onClick={() => go({ section: 'packs' })}>
          <ArrowLeft className="size-4" aria-hidden /> All packs
        </button>
        <PageTitle sub={open && `${open.companion.name}. ${open.soldCount ? `Bought ${count(open.soldCount, 'time')}, for ${count(open.tokensEarned, 'token')} in all.` : 'Not bought yet.'}`}>
          {open?.title ?? 'New pack'}
        </PageTitle>
        <Details key={open ? JSON.stringify([open.title, open.description, open.priceTokens]) : 'new'} pack={open ?? null} companions={companions} reload={list.reload} go={go} />
        {open && <Items pack={open} list={list} />}
      </>
    );

  return (
    <>
      <Button className="w-fit" onClick={() => go({ section: 'packs', who: 'new' })}>
        <Plus className="size-4" aria-hidden /> New pack
      </Button>
      {list.rows.length === 0 && <Empty title="No packs yet">A pack is a set of photos and long videos of one character. People see it blurred until they open it with tokens.</Empty>}
      <ul>
        {list.rows.map((p, i, all) => (
          <ItemRow
            key={p.id}
            picture={<Thumb file={p.items[0]?.file ?? null} />}
            title={p.title}
            sub={`${p.companion.name}, ${count(p.items.length, 'item')}, ${count(p.priceTokens, 'token')}, bought ${count(p.soldCount, 'time')}`}
            badge={<Badge tone={p.isLive ? 'ok' : 'plain'}>{p.isLive ? 'Live' : 'Hidden'}</Badge>}
          >
            <Toggle checked={p.isLive} onChange={(isLive) => void list.change(`/admin/packs/${p.id}`, 'PATCH', { isLive })} label={`${p.title} live`} />
            <Movers i={i} n={all.length} name={p.title} onMove={(by) => list.move(i, by)} />
            <button type="button" className={ghost} onClick={() => go({ section: 'packs', who: p.id })} aria-label={`Open ${p.title}`}>
              Open
            </button>
          </ItemRow>
        ))}
      </ul>
    </>
  );
}

function Details({ pack, companions, reload, go }: { pack: AdminPack | null; companions: AdminCompanion[]; reload: () => void; go: (p: Place) => void }) {
  const { call, toast } = useApp();
  const start = { companionId: pack?.companion.id ?? '', title: pack?.title ?? '', description: pack?.description ?? '', price: String(pack?.priceTokens ?? 120) };
  const [v, setV] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { title: v.title, description: v.description, priceTokens: Number(v.price), ...(pack ? {} : { companionId: v.companionId }) };
      const saved = await call<{ id: string }>(pack ? `/admin/packs/${pack.id}` : '/admin/packs', { method: pack ? 'PATCH' : 'POST', body });
      toast('Saved.');
      reload();
      if (!pack) go({ section: 'packs', who: saved.id });
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  }
  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <Card title="About it">
        <div className="grid gap-5 sm:grid-cols-2">
          <CompanionSelect companions={companions} value={v.companionId} disabled={!!pack} onChange={(companionId) => setV({ ...v, companionId })} />
          <Field label="Price in tokens" hint="Plans include 69, 350 or 1,000 tokens unless you changed that.">
            <input className={input} type="number" min={1} max={100000} required value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} />
          </Field>
          <Field label="Title">
            <input className={input} required maxLength={80} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
          </Field>
          <Field label="What’s inside (optional)" hint="Everyone can read this before they buy, so it has to be true.">
            <textarea className={input} rows={2} maxLength={400} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
          </Field>
        </div>
      </Card>
      <SaveBar dirty={JSON.stringify(v) !== JSON.stringify(start)} busy={busy} error={error} label={pack ? 'Save changes' : 'Create pack'} onReset={pack ? () => setV(start) : undefined} />
    </form>
  );
}

function Items({ pack, list }: { pack: AdminPack; list: ReturnType<typeof useRows<AdminPack>> }) {
  const { call } = useApp();
  const { items } = pack;
  function move(i: number, by: 1 | -1) {
    const ids = items.map((x) => x.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    void list.change('/admin/order', 'POST', { kind: 'items', ids });
  }
  return (
    <>
      <Card
        title="Photos and videos"
        hint="The first one is the cover, blurred for people who haven’t opened the pack. Nothing in here is ever sent in chat."
        action={
          <UploadButton
            kind="both"
            multiple
            onFile={async (f) => {
              await call(`/admin/packs/${pack.id}/items`, { body: { fileId: f.id, caption: '' } });
              list.reload();
            }}
          >
            Add files
          </UploadButton>
        }
      >
        {!items.length && <p>Nothing in it yet.</p>}
        <ul>
          {items.map((it, i) => (
            <li key={it.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule py-3 first:border-0">
              <a href={it.file.url} target="_blank" rel="noreferrer" aria-label={`Open item ${i + 1}`}>
                <Thumb file={it.file} />
              </a>
              <div className="min-w-56 flex-1">
                <TitleInput
                  key={it.caption}
                  max={200}
                  label={`Caption of item ${i + 1}`}
                  value={it.caption}
                  onSave={(caption) => void list.change(`/admin/pack-items/${it.id}`, 'PATCH', { caption })}
                  placeholder="Caption (optional)"
                />
                <p className="mt-1 text-sm">{it.file.type === 'VIDEO' ? `Video${it.file.seconds === null ? '' : `, ${length(it.file.seconds)}`}` : 'Photo'}</p>
              </div>
              <Movers i={i} n={items.length} name={`item ${i + 1}`} onMove={(by) => move(i, by)} />
              <ConfirmButton
                label={`Delete item ${i + 1}`}
                ask={pack.soldCount ? 'People who bought it lose this one.' : undefined}
                confirm="Delete"
                onConfirm={() => void list.change(`/admin/pack-items/${it.id}`, 'DELETE')}
              >
                <Trash2 className="size-4" />
              </ConfirmButton>
            </li>
          ))}
        </ul>
      </Card>
      <Card
        title={pack.isLive ? 'It’s on sale' : 'It’s hidden'}
        hint={pack.soldCount ? 'If you hide it, people who bought it keep it. It can’t be deleted any more.' : items.length ? undefined : 'Add at least one photo or video first.'}
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={pack.isLive ? 'plain' : 'red'} disabled={!pack.isLive && !items.length} onClick={() => void list.change(`/admin/packs/${pack.id}`, 'PATCH', { isLive: !pack.isLive })}>
            {pack.isLive ? 'Take it off sale' : 'Put it on sale'}
          </Button>
          {!pack.soldCount && (
            <ConfirmButton label={`Delete ${pack.title}`} ask="This deletes everything in it." confirm="Delete pack" onConfirm={() => void list.change(`/admin/packs/${pack.id}`, 'DELETE')}>
              Delete
            </ConfirmButton>
          )}
        </div>
      </Card>
    </>
  );
}
