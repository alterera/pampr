'use client';

import type { AdminBanner, AdminCompanion, AdminPack, AdminSeries } from '@pampr/contracts';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/components/providers';
import { Avatar, Button, Notice, Toggle } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate } from '@/lib/plans';
import { FileField, FormDialog, ItemRow, moved, Movers, Thumb, useRows } from './product-ui';
import { Badge, Card, ConfirmButton, Field, fromLocalInput, input, toLocalInput } from './ui';

const PAGES = [
  { href: '/pricing', label: 'Subscription' },
  { href: '/private', label: 'Private content' },
  { href: '/shorts', label: 'Shorts' },
  { href: '/clips', label: 'Discover' },
  { href: '/live', label: 'Live rooms' },
];

function target(href: string, companions: AdminCompanion[]) {
  const page = PAGES.find((p) => p.href === href);
  if (page) return page.label;
  const name = companions.find((c) => href.startsWith(`/c/${c.id}`))?.name;
  if (name) return `the chat with ${name}`;
  return href.startsWith('/shorts/') ? 'a series' : href.startsWith('/private/') ? 'a private pack' : href;
}

function when({ isLive, startsAt, endsAt }: AdminBanner): { text: string; tone: 'ok' | 'warn' | 'plain' } {
  if (!isLive) return { text: 'Hidden', tone: 'plain' };
  if (endsAt && new Date(endsAt) <= new Date()) return { text: 'Ended', tone: 'plain' };
  if (startsAt && new Date(startsAt) > new Date()) return { text: `From ${formatDate(startsAt)}`, tone: 'warn' };
  return { text: 'Live', tone: 'ok' };
}

/** Admin → Home page: the banners on top, and who comes first. */
export function HomePage({ companions, reload }: { companions: AdminCompanion[] | null; reload: () => Promise<void> }) {
  const banners = useRows<AdminBanner>('/admin/banners', 'banners');
  const [editing, setEditing] = useState<AdminBanner | 'new' | null>(null);
  return (
    <>
      <Card
        title="Banners"
        hint="The big pictures on top of Home. Without any, Home starts with the characters."
        action={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden /> Add a banner
          </Button>
        }
      >
        {banners.error && <Notice>{banners.error}</Notice>}
        {!banners.rows && !banners.error && <div className="wait h-40" />}
        {banners.rows?.length === 0 && <p>No banners yet.</p>}
        <ul>
          {banners.rows?.map((b, i, all) => {
            const state = when(b);
            return (
              <ItemRow key={b.id} picture={<Thumb file={b.file} className="h-16 w-28" />} title={b.title} sub={`“${b.button}” opens ${target(b.href, companions ?? [])}`} badge={<Badge tone={state.tone}>{state.text}</Badge>}>
                <Toggle checked={b.isLive} onChange={(isLive) => void banners.change(`/admin/banners/${b.id}`, 'PATCH', { isLive })} label={`${b.title} on Home`} />
                <Movers i={i} n={all.length} name={b.title} onMove={(by) => banners.move(i, by)} />
                <button type="button" className="icon-btn text-muted" onClick={() => setEditing(b)} aria-label={`Edit ${b.title}`} title="Edit">
                  <Pencil className="size-4" />
                </button>
                <ConfirmButton label={`Delete ${b.title}`} confirm="Delete" onConfirm={() => void banners.change(`/admin/banners/${b.id}`, 'DELETE')}>
                  <Trash2 className="size-4" />
                </ConfirmButton>
              </ItemRow>
            );
          })}
        </ul>
      </Card>
      <Featured companions={companions} reload={reload} />
      {editing && <BannerForm banner={editing === 'new' ? null : editing} companions={companions ?? []} onClose={() => setEditing(null)} onSaved={banners.reload} />}
    </>
  );
}

function Featured({ companions, reload }: { companions: AdminCompanion[] | null; reload: () => Promise<void> }) {
  const { call, handleError } = useApp();
  const [busy, setBusy] = useState(false);
  if (!companions) return <div className="wait h-64" />;
  const first = companions.filter((c) => c.featuredRank !== null).sort((a, b) => a.featuredRank! - b.featuredRank!);
  const rest = companions.filter((c) => c.featuredRank === null);

  async function save(ids: string[]) {
    setBusy(true);
    try {
      await call('/admin/order', { body: { kind: 'featured', ids } });
      await reload();
    } catch (e) {
      handleError(e);
    }
    setBusy(false);
  }
  const ids = first.map((c) => c.id);
  return (
    <Card title="Featured characters" hint="These come first on Home, in this order. Everyone else follows. Labels for live, series and private content show up by themselves.">
      <ul>
        {first.map((c, i) => (
          <ItemRow key={c.id} picture={<Avatar src={c.profilePhotoUrl} name={c.name} className="size-12" />} title={`${i + 1}. ${c.name}`} sub={c.isActive ? undefined : 'Hidden, so not on Home'}>
            <Movers i={i} n={first.length} name={c.name} onMove={(by) => !busy && void save(moved(ids, i, by))} />
            <button type="button" className="icon-btn text-muted" disabled={busy} onClick={() => void save(ids.filter((id) => id !== c.id))} aria-label={`Take ${c.name} out`} title="Take out">
              <X className="size-4" />
            </button>
          </ItemRow>
        ))}
      </ul>
      {!first.length && <p>Nobody picked yet, so the oldest come first.</p>}
      {rest.length > 0 && (
        <div className="mt-4 max-w-xs">
          <Field label="Add a character">
            <select className={input} value="" disabled={busy} onChange={(e) => void save([...ids, e.target.value])}>
              <option value="" disabled>
                Pick one
              </option>
              {rest.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
    </Card>
  );
}

function BannerForm({ banner, companions, onClose, onSaved }: { banner: AdminBanner | null; companions: AdminCompanion[]; onClose: () => void; onSaved: () => void }) {
  const { call } = useApp();
  const { data: series } = useLoad<AdminSeries[]>('/admin/series');
  const { data: packs } = useLoad<AdminPack[]>('/admin/packs');
  const [file, setFile] = useState(banner?.file ?? null);
  const [v, setV] = useState({
    title: banner?.title ?? '',
    text: banner?.text ?? '',
    button: banner?.button ?? '',
    href: banner?.href ?? '',
    startsAt: toLocalInput(banner?.startsAt ?? null),
    endsAt: toLocalInput(banner?.endsAt ?? null),
  });
  const set = (key: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [key]: e.target.value });

  const groups = [
    { label: 'Pages', items: PAGES },
    { label: 'Chat with', items: companions.map((c) => ({ href: `/c/${c.id}/chat`, label: c.name })) },
    { label: 'Series', items: (series ?? []).map((s) => ({ href: `/shorts/${s.id}`, label: s.title })) },
    { label: 'Private content', items: (packs ?? []).map((p) => ({ href: `/private/${p.id}`, label: `${p.companion.name}: ${p.title}` })) },
  ];
  const known = !v.href || groups.some((g) => g.items.some((i) => i.href === v.href));

  async function save() {
    const body = { ...v, fileId: file!.id, startsAt: fromLocalInput(v.startsAt), endsAt: fromLocalInput(v.endsAt) };
    await call(banner ? `/admin/banners/${banner.id}` : '/admin/banners', { method: banner ? 'PATCH' : 'POST', body });
    onSaved();
  }
  return (
    <FormDialog title={banner ? 'Edit banner' : 'New banner'} onClose={onClose} onSave={save} ready={!!file}>
      <FileField label="Picture" kind="image" file={file} onChange={setFile} hint="Wide, at least 2000 pixels. Phones show the middle, so keep the person there." />
      <Field label="Title">
        <input className={input} required maxLength={80} value={v.title} onChange={set('title')} />
      </Field>
      <Field label="Text (optional)">
        <input className={input} maxLength={160} value={v.text} onChange={set('text')} />
      </Field>
      <Field label="Button">
        <input className={input} required maxLength={30} value={v.button} onChange={set('button')} placeholder="Chat with Aanya" />
      </Field>
      <Field label="The button opens">
        <select className={input} required value={v.href} onChange={set('href')}>
          <option value="" disabled>
            Pick a page
          </option>
          {!known && <option value={v.href}>{v.href}</option>}
          {groups.map(
            (g) =>
              g.items.length > 0 && (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map((i) => (
                    <option key={i.href} value={i.href}>
                      {i.label}
                    </option>
                  ))}
                </optgroup>
              ),
          )}
        </select>
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="From (optional)">
          <input className={input} type="datetime-local" value={v.startsAt} onChange={set('startsAt')} />
        </Field>
        <Field label="Until (optional)">
          <input className={input} type="datetime-local" value={v.endsAt} min={v.startsAt || undefined} onChange={set('endsAt')} />
        </Field>
      </div>
      {!banner && <p className="text-sm">It starts hidden. Switch it on in the list when you’re happy with it.</p>}
    </FormDialog>
  );
}
