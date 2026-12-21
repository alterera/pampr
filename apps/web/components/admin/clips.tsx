'use client';

import type { AdminClip, AdminCompanion, AdminPack, AdminSeries } from '@pampr/contracts';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/components/providers';
import { Button, Empty, Notice, Toggle } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { CompanionSelect, FileField, FormDialog, ItemRow, Movers, Thumb, useRows } from './product-ui';
import { Badge, ConfirmButton, Field, input } from './ui';

/** Admin → Discover clips: the short videos people swipe through. */
export function Clips({ companions }: { companions: AdminCompanion[] | null }) {
  const clips = useRows<AdminClip>('/admin/clips', 'clips');
  const { data: series } = useLoad<AdminSeries[]>('/admin/series');
  const { data: packs } = useLoad<AdminPack[]>('/admin/packs');
  const [editing, setEditing] = useState<AdminClip | 'new' | null>(null);

  const opens = (c: AdminClip) => {
    if (c.seriesId) return `Opens the series ${series?.find((s) => s.id === c.seriesId)?.title ?? ''}`;
    if (c.packId) return `Opens the pack ${packs?.find((p) => p.id === c.packId)?.title ?? ''}`;
    return 'Opens the chat';
  };
  return (
    <>
      <Button className="w-fit" disabled={!companions} onClick={() => setEditing('new')}>
        <Plus className="size-4" aria-hidden /> Add a clip
      </Button>
      {clips.error && <Notice>{clips.error}</Notice>}
      {!clips.rows && !clips.error && <div className="wait h-64" />}
      {clips.rows?.length === 0 && <Empty title="No clips yet">Upright videos of 5 to 30 seconds work best. Everyone can watch them, with or without Premium.</Empty>}
      <ul>
        {clips.rows?.map((c, i, all) => {
          const name = `${c.companion.name}, clip ${i + 1}`;
          return (
            <ItemRow
              key={c.id}
              picture={
                <a href={c.file.url} target="_blank" rel="noreferrer" aria-label={`Watch ${name}`}>
                  <Thumb file={c.file} />
                </a>
              }
              title={c.companion.name}
              sub={[c.caption, opens(c)].filter(Boolean).join('. ')}
              badge={<Badge tone={c.isLive ? 'ok' : 'plain'}>{c.isLive ? 'Live' : 'Hidden'}</Badge>}
            >
              <Toggle checked={c.isLive} onChange={(isLive) => void clips.change(`/admin/clips/${c.id}`, 'PATCH', { isLive })} label={`${name} live`} />
              <Movers i={i} n={all.length} name={name} onMove={(by) => clips.move(i, by)} />
              <button type="button" className="icon-btn text-muted" onClick={() => setEditing(c)} aria-label={`Edit ${name}`} title="Edit">
                <Pencil className="size-4" />
              </button>
              <ConfirmButton label={`Delete ${name}`} confirm="Delete" onConfirm={() => void clips.change(`/admin/clips/${c.id}`, 'DELETE')}>
                <Trash2 className="size-4" />
              </ConfirmButton>
            </ItemRow>
          );
        })}
      </ul>
      {editing && companions && (
        <ClipForm clip={editing === 'new' ? null : editing} companions={companions} series={series ?? []} packs={packs ?? []} onClose={() => setEditing(null)} onSaved={clips.reload} />
      )}
    </>
  );
}

function ClipForm({
  clip,
  companions,
  series,
  packs,
  onClose,
  onSaved,
}: {
  clip: AdminClip | null;
  companions: AdminCompanion[];
  series: AdminSeries[];
  packs: AdminPack[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useApp();
  const [file, setFile] = useState(clip?.file ?? null);
  const [companionId, setCompanionId] = useState(clip?.companion.id ?? '');
  const [caption, setCaption] = useState(clip?.caption ?? '');
  const [opens, setOpens] = useState(clip?.seriesId ? `s:${clip.seriesId}` : clip?.packId ? `p:${clip.packId}` : 'chat');
  const theirSeries = series.filter((s) => s.cast.some((c) => c.id === companionId));
  const theirPacks = packs.filter((p) => p.companion.id === companionId);

  async function save() {
    const [kind, id] = opens.split(/:(.*)/);
    const body = { companionId, fileId: file!.id, caption, seriesId: kind === 's' ? id : null, packId: kind === 'p' ? id : null };
    await call(clip ? `/admin/clips/${clip.id}` : '/admin/clips', { method: clip ? 'PATCH' : 'POST', body });
    onSaved();
  }
  return (
    <FormDialog title={clip ? 'Edit clip' : 'New clip'} onClose={onClose} onSave={save} ready={!!file && !!companionId}>
      <FileField label="Video" kind="video" file={file} onChange={setFile} hint="Upright, like a phone screen." />
      <CompanionSelect
        companions={companions}
        value={companionId}
        onChange={(id) => {
          setCompanionId(id);
          setOpens('chat');
        }}
      />
      <Field label="Caption (optional)">
        <input className={input} maxLength={200} value={caption} onChange={(e) => setCaption(e.target.value)} />
      </Field>
      <Field label="The button opens" hint="While a series or pack is hidden, the button opens the chat instead.">
        <select className={input} value={opens} onChange={(e) => setOpens(e.target.value)}>
          <option value="chat">Their chat</option>
          {theirSeries.map((s) => (
            <option key={s.id} value={`s:${s.id}`}>
              Series: {s.title}
            </option>
          ))}
          {theirPacks.map((p) => (
            <option key={p.id} value={`p:${p.id}`}>
              Private content: {p.title}
            </option>
          ))}
        </select>
      </Field>
      {!clip && <p className="text-sm">It starts hidden. Switch it on in the list.</p>}
    </FormDialog>
  );
}
