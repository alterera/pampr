'use client';

import type { AdminCompanion, AdminSeries } from '@pampr/contracts';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Button, Empty, Notice, PageTitle, Toggle } from '@/components/ui';
import { count } from '@/lib/plans';
import { length } from '@/lib/time';
import type { Place } from './place';
import { FileField, ItemRow, Movers, Thumb, UploadButton, useRows } from './product-ui';
import { Badge, Card, ConfirmButton, errMsg, Field, ghost, input, SaveBar } from './ui';

/** Admin → Series: every series, then one of them with its episodes. Episodes are the shorts. */
export function Series({ companions, who, go }: { companions: AdminCompanion[] | null; who?: string; go: (p: Place) => void }) {
  const list = useRows<AdminSeries>('/admin/series', 'series');
  if (list.error && !list.rows) return <Notice>{list.error}</Notice>;
  if (!list.rows || !companions) return <div className="wait h-64" />;

  const open = list.rows.find((s) => s.id === who);
  if (who === 'new' || open)
    return (
      <>
        <button type="button" className={`${ghost} w-fit`} onClick={() => go({ section: 'series' })}>
          <ArrowLeft className="size-4" aria-hidden /> All series
        </button>
        <PageTitle>{open?.title ?? 'New series'}</PageTitle>
        {/* A saved change comes back as a new version, and the form starts from it. */}
        <Details key={open ? JSON.stringify([open.title, open.description, open.cover.id, open.cast]) : 'new'} series={open ?? null} companions={companions} reload={list.reload} go={go} />
        {open && <Episodes series={open} list={list} />}
      </>
    );

  return (
    <>
      <Button className="w-fit" onClick={() => go({ section: 'series', who: 'new' })}>
        <Plus className="size-4" aria-hidden /> New series
      </Button>
      {list.rows.length === 0 && <Empty title="No series yet">A series is a story in short episodes, with one or more characters. The first episode is free for everyone.</Empty>}
      <ul>
        {list.rows.map((s, i, all) => (
          <ItemRow
            key={s.id}
            picture={<Thumb file={s.cover} />}
            title={s.title}
            sub={`${s.cast.map((c) => c.name).join(', ')}, ${count(s.episodes.length, 'episode')}, ${count(
              s.episodes.reduce((n, e) => n + e.views, 0),
              'view',
            )}`}
            badge={<Badge tone={s.isLive ? 'ok' : 'plain'}>{s.isLive ? 'Live' : 'Hidden'}</Badge>}
          >
            <Toggle checked={s.isLive} onChange={(isLive) => void list.change(`/admin/series/${s.id}`, 'PATCH', { isLive })} label={`${s.title} live`} />
            <Movers i={i} n={all.length} name={s.title} onMove={(by) => list.move(i, by)} />
            <button type="button" className={ghost} onClick={() => go({ section: 'series', who: s.id })} aria-label={`Open ${s.title}`}>
              Open
            </button>
          </ItemRow>
        ))}
      </ul>
    </>
  );
}

function Details({ series, companions, reload, go }: { series: AdminSeries | null; companions: AdminCompanion[]; reload: () => void; go: (p: Place) => void }) {
  const { call, toast } = useApp();
  const start = { title: series?.title ?? '', description: series?.description ?? '', companionIds: series?.cast.map((c) => c.id) ?? [] };
  const [v, setV] = useState(start);
  const [cover, setCover] = useState(series?.cover ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(v) !== JSON.stringify(start) || cover?.id !== series?.cover.id;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!cover) return setError('Upload a cover first.');
    if (!v.companionIds.length) return setError('Pick who is in it.');
    setBusy(true);
    setError(null);
    try {
      const saved = await call<{ id: string }>(series ? `/admin/series/${series.id}` : '/admin/series', { method: series ? 'PATCH' : 'POST', body: { ...v, coverId: cover.id } });
      toast('Saved.');
      reload();
      setBusy(false);
      setV(v);
      if (!series) go({ section: 'series', who: saved.id });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <Card title="About it">
        <div className="flex flex-col gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Title">
              <input className={input} required maxLength={80} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
            </Field>
            <Field label="What it’s about (optional)">
              <textarea className={input} rows={2} maxLength={400} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
            </Field>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[0.9375rem] font-medium text-fg">Who is in it</legend>
            <div className="flex flex-wrap gap-2">
              {companions.map((c) => {
                const on = v.companionIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setV({ ...v, companionIds: on ? v.companionIds.filter((id) => id !== c.id) : [...v.companionIds, c.id] })}
                    className={`btn ${on ? 'bg-white text-ink' : 'border border-rule text-fg'}`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <FileField label="Cover" kind="image" file={cover} onChange={setCover} hint="Upright, like a phone screen." />
        </div>
      </Card>
      <SaveBar
        dirty={dirty}
        busy={busy}
        error={error}
        label={series ? 'Save changes' : 'Create series'}
        onReset={
          series
            ? () => {
                setV(start);
                setCover(series.cover);
              }
            : undefined
        }
      />
    </form>
  );
}

function Episodes({ series, list }: { series: AdminSeries; list: ReturnType<typeof useRows<AdminSeries>> }) {
  const { call } = useApp();
  const { episodes } = series;
  const live = episodes.filter((e) => e.isLive).length;

  function move(i: number, by: 1 | -1) {
    const ids = episodes.map((e) => e.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    void list.change('/admin/order', 'POST', { kind: 'episodes', ids });
  }
  return (
    <>
      <Card
        title="Episodes"
        hint="Upright videos, in the order people watch them. The first live one is free, the rest need Premium."
        action={
          <UploadButton
            kind="video"
            multiple
            onFile={async (f) => {
              await call(`/admin/series/${series.id}/episodes`, { body: { fileId: f.id, title: '' } });
              list.reload();
            }}
          >
            Add episodes
          </UploadButton>
        }
      >
        {!episodes.length && <p>No episodes yet.</p>}
        <ul>
          {episodes.map((e, i) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule py-3 first:border-0">
              <a href={e.file.url} target="_blank" rel="noreferrer" aria-label={`Watch episode ${i + 1}`}>
                <Thumb file={e.file} />
              </a>
              <div className="min-w-56 flex-1">
                <TitleInput
                  key={e.title}
                  label={`Title of episode ${i + 1}`}
                  value={e.title}
                  onSave={(title) => void list.change(`/admin/episodes/${e.id}`, 'PATCH', { title })}
                  placeholder={`Episode ${i + 1}`}
                />
                <p className="mt-1 text-sm">
                  {e.file.seconds !== null && `${length(e.file.seconds)}, `}
                  {count(e.views, 'view')}
                </p>
              </div>
              <Toggle checked={e.isLive} onChange={(isLive) => void list.change(`/admin/episodes/${e.id}`, 'PATCH', { isLive })} label={`Episode ${i + 1} live`} />
              <Movers i={i} n={episodes.length} name={`episode ${i + 1}`} onMove={(by) => move(i, by)} />
              <ConfirmButton label={`Delete episode ${i + 1}`} confirm="Delete" onConfirm={() => void list.change(`/admin/episodes/${e.id}`, 'DELETE')}>
                <Trash2 className="size-4" />
              </ConfirmButton>
            </li>
          ))}
        </ul>
      </Card>
      <Card title={series.isLive ? 'It’s live' : 'It’s hidden'} hint={live ? `${count(live, 'episode')} ready to watch.` : 'Switch on at least one episode first.'}>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={series.isLive ? 'plain' : 'red'} disabled={!series.isLive && !live} onClick={() => void list.change(`/admin/series/${series.id}`, 'PATCH', { isLive: !series.isLive })}>
            {series.isLive ? 'Hide the series' : 'Publish the series'}
          </Button>
          <ConfirmButton label={`Delete ${series.title}`} ask="This deletes every episode too." confirm="Delete series" onConfirm={() => void list.change(`/admin/series/${series.id}`, 'DELETE')}>
            Delete
          </ConfirmButton>
        </div>
      </Card>
    </>
  );
}

/** Saves itself when they leave the box or press Enter. */
export function TitleInput({ label, value, onSave, placeholder, max = 80 }: { label: string; value: string; onSave: (v: string) => void; placeholder?: string; max?: number }) {
  const [text, setText] = useState(value);
  return (
    <input
      className={input}
      aria-label={label}
      value={text}
      maxLength={max}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
      onBlur={() => text.trim() !== value && onSave(text.trim())}
    />
  );
}
