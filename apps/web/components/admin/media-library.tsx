'use client';

import { Clapperboard, Eye, EyeOff, Save, Send, Trash2, Upload, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Button, Empty, Notice, Segmented, Spinner } from '@/components/ui';
import type { AdminCompanion, AdminMedia, AiSettings } from '@pampr/contracts';
import { ModelPicker, useCatalog } from './model-picker';
import { emptyDraft, PostFields, type PostDraft } from './posts';
import { Card, ChipInput, ConfirmButton, errMsg, Field, fromLocalInput, ghost, input, primary } from './ui';

/** Admin → Chat media: a companion's photo/video library. Generate or upload → review → go live. */
type Filter = 'all' | 'caption' | 'draft' | 'live' | 'video';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'caption', label: 'No caption' },
  { value: 'draft', label: 'Drafts' },
  { value: 'live', label: 'Live' },
  { value: 'video', label: 'Videos' },
];
/** The tags that decide when a photo fits. "explicit" ones wait for a request or an intimate moment. */
const LEVELS = ['everyday', 'dressed up', 'flirty', 'explicit'];

export function MediaLibrary({ companion, onChanged }: { companion: AdminCompanion; onChanged: () => void }) {
  const { call, toast } = useApp();
  const [items, setItems] = useState<AdminMedia[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [goingLive, setGoingLive] = useState(false);
  // Open while making something. "Animate" on a photo opens it in video mode with that photo as the first frame.
  const [maker, setMaker] = useState<{ source: string | null; n: number } | null>(null);
  const makerRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    () =>
      call<AdminMedia[]>(`/admin/companions/${companion.id}/media`)
        .then(setItems)
        .catch((e: unknown) => setError(errMsg(e))),
    [call, companion.id],
  );
  useEffect(() => {
    void load();
  }, [load]);

  // Running video jobs: ask the server to check on them every 5 s.
  const generatingKey = (items?.filter((m) => m.status === 'GENERATING').map((m) => m.id) ?? []).join(',');
  useEffect(() => {
    if (!generatingKey) return;
    const t = setInterval(async () => {
      for (const id of generatingKey.split(',')) {
        try {
          const m = await call<AdminMedia>(`/admin/media/${id}`);
          if (m.status !== 'GENERATING') setItems((xs) => xs?.map((x) => (x.id === id ? m : x)) ?? xs);
        } catch {
          /* keep polling */
        }
      }
    }, 5000);
    return () => clearInterval(t);
  }, [call, generatingKey]);

  const add = (m: AdminMedia | AdminMedia[]) => setItems((xs) => [...(Array.isArray(m) ? m : [m]), ...(xs ?? [])]);
  const change = (m: AdminMedia) => {
    const wasLive = items?.find((x) => x.id === m.id)?.isLive;
    setItems((xs) => xs?.map((x) => (x.id === m.id ? m : x)) ?? xs);
    if (wasLive !== m.isLive) onChanged();
  };

  const all = items ?? [];
  const is: Record<Filter, (m: AdminMedia) => boolean> = {
    all: () => true,
    caption: (m) => m.status === 'READY' && !m.caption.trim(),
    draft: (m) => !m.isLive,
    live: (m) => m.isLive,
    video: (m) => m.type === 'VIDEO',
  };
  const shown = all.filter(is[filter]);
  const ready = all.filter((m) => m.status === 'READY' && !m.isLive && m.caption.trim());

  async function allLive() {
    setGoingLive(true);
    let done = 0;
    try {
      for (const m of ready) {
        const next = await call<AdminMedia>(`/admin/media/${m.id}`, { method: 'PATCH', body: { isLive: true } });
        setItems((xs) => xs?.map((x) => (x.id === next.id ? next : x)) ?? xs);
        done++;
      }
      toast(`${done} live. ${companion.name} can send them now.`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setGoingLive(false);
      if (done) onChanged();
    }
  }

  function openMaker(source: string | null) {
    setMaker((m) => ({ source, n: (m?.n ?? 0) + 1 }));
    requestAnimationFrame(() => makerRef.current?.scrollIntoView({ block: 'start' }));
  }

  return (
    <div className="flex flex-col gap-6">
      {items && !all.some((m) => m.isLive) && (
        <Notice tone="warn">
          {companion.name} has nothing to send yet, so asking for a photo gets a playful excuse. Add some, say what each one shows, then make them live.
        </Notice>
      )}
      <UploadArea companionId={companion.id} onCreated={add} onGenerate={() => (maker ? setMaker(null) : openMaker(null))} generating={!!maker} />
      {maker && (
        <div ref={makerRef} className="scroll-mt-20">
          <Generator key={maker.n} companion={companion} readyImages={all.filter((m) => m.type === 'IMAGE' && m.status === 'READY')} initialSource={maker.source} onCreated={add} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Show" value={filter} options={FILTERS.map((f) => ({ ...f, label: `${f.label} ${all.filter(is[f.value]).length}` }))} onChange={setFilter} />
        {ready.length > 0 && (
          <Button busy={goingLive} onClick={() => void allLive()}>
            Make {ready.length === 1 ? 'the captioned one' : `all ${ready.length} captioned`} live
          </Button>
        )}
      </div>
      {error && <Notice>{error}</Notice>}
      {!items && !error && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="wait aspect-[4/5]" />
          ))}
        </div>
      )}
      {items && shown.length === 0 && <Empty title={all.length ? 'None of those' : 'No photos yet'}>{all.length ? 'Try another filter.' : 'Drop a few above. About twenty is a good start.'}</Empty>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {shown.map((m) => (
          <MediaCard
            key={m.id}
            item={m}
            onChange={change}
            onRemoved={(id) => {
              setItems((xs) => xs?.filter((x) => x.id !== id) ?? xs);
              if (m.isLive) onChanged();
            }}
            onMakeVideo={() => openMaker(m.id)}
          />
        ))}
      </div>
    </div>
  );
}

// ---------- Generate ----------

function Generator({
  companion,
  readyImages,
  initialSource,
  onCreated,
}: {
  companion: AdminCompanion;
  readyImages: AdminMedia[];
  initialSource: string | null;
  onCreated: (m: AdminMedia | AdminMedia[]) => void;
}) {
  const { call } = useApp();
  const [mode, setMode] = useState<'image' | 'video'>(initialSource ? 'video' : 'image');
  const [defaults, setDefaults] = useState<AiSettings | null>(null);
  const [model, setModelRaw] = useState('');
  const [prompt, setPrompt] = useState('');
  const [caption, setCaption] = useState('');
  const [n, setN] = useState(2);
  const [sourceId, setSourceId] = useState(initialSource ?? '');
  // null = use the model's sensible default (derived below)
  const [sizeChoice, setSizeChoice] = useState<string | null>(null);
  const [durationChoice, setDurationChoice] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    call<AiSettings>('/admin/ai/settings').then(setDefaults).catch(() => undefined);
  }, [call]);

  const effectiveModel = model || (mode === 'image' ? defaults?.imageModel : defaults?.videoModel) || '';
  const { models } = useCatalog(mode);
  const meta = models?.find((m) => m.id === effectiveModel);
  const sizes = useMemo(() => meta?.resolutions ?? [], [meta]);

  // Defaults per model: a portrait size for photos, the cheapest resolution and 5 s (if allowed) for videos.
  const defaultSize =
    mode === 'image'
      ? (sizes.find((x) => {
          const [w, h] = x.split('x').map(Number);
          return h > w;
        }) ?? '')
      : (sizes[0] ?? '');
  const defaultDuration = meta?.durations.length && !meta.durations.includes(5) ? meta.durations[0] : 5;
  const size = sizeChoice ?? defaultSize;
  const resolution = size;
  const duration = durationChoice ?? defaultDuration;
  const setModel = (v: string) => {
    setModelRaw(v);
    setSizeChoice(null);
    setDurationChoice(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'image') {
        const created = await call<AdminMedia[]>(`/admin/companions/${companion.id}/media/generate-image`, {
          body: { prompt, n, ...(model ? { model } : {}), ...(size ? { size } : {}), ...(caption ? { caption } : {}) },
        });
        onCreated(created);
        setMsg(`${created.length} photo${created.length === 1 ? '' : 's'} added below as drafts.`);
      } else {
        const created = await call<AdminMedia>(`/admin/companions/${companion.id}/media/generate-video`, {
          body: { sourceMediaId: sourceId, prompt, duration, ...(model ? { model } : {}), ...(resolution ? { resolution } : {}), ...(caption ? { caption } : {}) },
        });
        onCreated(created);
        setMsg('Video started. It usually takes 1–5 minutes; the card below updates by itself.');
      }
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const source = readyImages.find((m) => m.id === sourceId);

  return (
    <Card title="Generate with AI" hint={companion.referenceSheetUrl ? undefined : `Upload a reference sheet for ${companion.name} (Companions, Photos) so the face stays the same. Until then the profile photo is used.`}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Segmented
          label="What to make"
          value={mode}
          options={[
            { value: 'image', label: 'Photos' },
            { value: 'video', label: 'Video' },
          ]}
          onChange={(m) => {
            setMode(m);
            setModel('');
          }}
        />

        {mode === 'video' && (
          <Field label="First frame" hint="Pick a ready photo from the library. The video animates it.">
            {readyImages.length === 0 ? (
              <p className="text-sm text-muted">Generate or upload a photo first.</p>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {readyImages.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSourceId(m.id)}
                    className={`relative size-20 shrink-0 overflow-hidden rounded-xl border-2 ${sourceId === m.id ? 'border-red' : 'border-transparent opacity-70 hover:opacity-100'}`}
                    title={m.caption}
                  >
                    <img src={m.mediaUrl ?? m.previewUrl ?? ''} alt={m.caption} className="size-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </Field>
        )}

        <Field
          label="Prompt"
          hint={mode === 'image' ? `Describe the scene. ${companion.name}'s reference image is attached automatically. Every person must be an adult.` : 'Describe the motion, e.g. “she smiles and waves at the camera, hair moving in the breeze”.'}
        >
          <textarea className={input} rows={3} required minLength={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Model" hint="Leave empty to use the default from AI models.">
            <ModelPicker kind={mode} value={model} onChange={setModel} placeholder={`Default: ${(mode === 'image' ? defaults?.imageModel : defaults?.videoModel) ?? '…'}`} onlyReference />
          </Field>
          <Field label="Caption (optional)" hint="What it shows. The companion picks media by caption.">
            <input className={input} maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={source?.caption || 'e.g. mirror selfie in a red saree'} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {mode === 'image' ? (
            <>
              <Field label="How many">
                <select className={input} value={n} onChange={(e) => setN(Number(e.target.value))}>
                  {[1, 2, 3, 4].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Size">
                <select className={input} value={size} onChange={(e) => setSizeChoice(e.target.value)}>
                  <option value="">Model default</option>
                  {sizes.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
            </>
          ) : (
            <>
              <Field label="Seconds">
                {meta?.durations.length ? (
                  <select className={input} value={duration} onChange={(e) => setDurationChoice(Number(e.target.value))}>
                    {meta.durations.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                ) : (
                  <input className={input} type="number" min={2} max={30} value={duration} onChange={(e) => setDurationChoice(Number(e.target.value))} />
                )}
              </Field>
              <Field label="Resolution">
                <select className={input} value={resolution} onChange={(e) => setSizeChoice(e.target.value)}>
                  <option value="">Model default</option>
                  {sizes.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <div className="col-span-2 flex items-end text-xs text-muted">{meta?.priceLabel ? `Cost: ${meta.priceLabel}` : null}</div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button className={primary} disabled={busy || (mode === 'video' && !sourceId)}>
            {busy ? <Spinner className="size-4" /> : <Wand2 className="size-4" />}
            {busy ? (mode === 'image' ? 'Generating… (up to a minute)' : 'Starting…') : mode === 'image' ? 'Generate photos' : 'Generate video'}
          </button>
          {msg && <span className="text-sm text-fg">{msg}</span>}
        </div>
      </form>
    </Card>
  );
}

// ---------- Upload ----------

const ACCEPT = 'image/*,video/mp4,video/webm,video/quicktime';

/** Drop a whole batch. Each file becomes a draft; captions come after, next to the picture. */
function UploadArea({ companionId, onCreated, onGenerate, generating }: { companionId: string; onCreated: (m: AdminMedia) => void; onGenerate: () => void; generating: boolean }) {
  const { call, toast } = useApp();
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);

  async function upload(list: FileList | null) {
    const files = [...(list ?? [])];
    if (!files.length || progress) return;
    setFailed([]);
    let ok = 0;
    for (const [i, file] of files.entries()) {
      setProgress({ done: i, total: files.length });
      const form = new FormData();
      form.append('file', file);
      form.append('caption', '');
      try {
        onCreated(await call<AdminMedia>(`/admin/companions/${companionId}/media`, { form }));
        ok++;
      } catch (e) {
        setFailed((f) => [...f, `${file.name}: ${errMsg(e)}`]);
      }
    }
    setProgress(null);
    if (ok) toast(`${ok} uploaded. Say what ${ok === 1 ? 'it shows' : 'they show'} next.`);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void upload(e.dataTransfer.files);
      }}
      className={`flex flex-col items-center gap-4 rounded-[1.75rem] border border-dashed p-6 text-center transition-colors sm:p-8 ${over ? 'border-fg bg-card' : 'border-rule'}`}
    >
      <p className="title-sm">{progress ? `Uploading ${progress.done + 1} of ${progress.total}` : 'Drop photos and videos here'}</p>
      <p className="text-[0.9375rem]">JPEG, PNG or WebP up to 15 MB. MP4, WebM or MOV up to 50 MB.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <label className={`${primary} focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-fg ${progress ? 'pointer-events-none opacity-45' : ''}`}>
          <Upload className="size-4" aria-hidden /> Choose files
          <input
            type="file"
            multiple
            accept={ACCEPT}
            disabled={!!progress}
            className="sr-only"
            onChange={(e) => {
              void upload(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
        <button type="button" className={ghost} aria-expanded={generating} onClick={onGenerate}>
          <Wand2 className="size-4" aria-hidden /> {generating ? 'Close the generator' : 'Generate with AI'}
        </button>
      </div>
      {failed.length > 0 && (
        <ul role="alert" className="text-left text-sm text-bad">
          {failed.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- Card ----------

function MediaCard({ item, onChange, onRemoved, onMakeVideo }: { item: AdminMedia; onChange: (m: AdminMedia) => void; onRemoved: (id: string) => void; onMakeVideo: () => void }) {
  const { call } = useApp();
  const [caption, setCaption] = useState(item.caption);
  const [tags, setTags] = useState(item.tags);
  const [draft, setDraft] = useState<PostDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = caption !== item.caption || tags.join() !== item.tags.join();

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      onChange(await call<AdminMedia>(`/admin/media/${item.id}`, { method: 'PATCH', body }));
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const r = await call<{ deleted: boolean; archived: boolean }>(`/admin/media/${item.id}`, { method: 'DELETE' });
      if (r.deleted) onRemoved(item.id);
      else onChange({ ...item, isLive: false });
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function post(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    setMsg(null);
    try {
      const { publishAt, ...rest } = draft;
      await call(`/admin/media/${item.id}/post`, { body: { ...rest, ...(publishAt ? { publishAt: fromLocalInput(publishAt) } : {}) } });
      setDraft(null);
      setMsg(publishAt ? 'Scheduled. It’s in the calendar.' : 'Posted.');
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const state = item.status === 'GENERATING' ? 'Making it…' : item.status === 'FAILED' ? 'Failed' : item.isLive ? 'Live' : 'Draft';
  const ready = item.status === 'READY';
  const extra = tags.filter((t) => !LEVELS.includes(t));

  return (
    <article className="flex flex-col overflow-hidden rounded-[1.75rem] border border-rule bg-card">
      <div className="relative aspect-[4/5] bg-ink-2">
        {ready && item.mediaUrl ? (
          item.type === 'VIDEO' ? (
            <video src={item.mediaUrl} poster={item.previewUrl ?? undefined} controls muted playsInline className="size-full object-cover" />
          ) : (
            <a href={item.mediaUrl} target="_blank" rel="noreferrer" aria-label="Open full size">
              <img src={item.mediaUrl} alt={item.caption} loading="lazy" className="size-full object-cover" />
            </a>
          )
        ) : (
          item.previewUrl && <img src={item.previewUrl} alt="" className="size-full object-cover opacity-60" />
        )}
        {item.status === 'GENERATING' && <Spinner className="absolute inset-0 m-auto size-8" />}
        <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[0.8125rem] font-medium ${item.isLive ? 'bg-ok text-ink' : item.status === 'FAILED' ? 'bg-bad text-ink' : 'bg-ink/80 text-fg'}`}>{state}</span>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        {item.status === 'FAILED' && <p className="text-sm text-bad">{item.error}</p>}
        <textarea className={input} rows={2} maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} aria-label="What it shows" placeholder="What it shows, e.g. mirror selfie in a red saree" />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="When it fits">
          {LEVELS.map((t) => {
            const on = tags.includes(t);
            return (
              <button key={t} type="button" aria-pressed={on} onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])} className={`min-h-9 cursor-pointer rounded-full px-3 text-sm transition-colors ${on ? 'bg-white text-ink' : 'border border-rule text-fg hover:bg-card'}`}>
                {t}
              </button>
            );
          })}
        </div>
        <details open={extra.length > 0}>
          <summary className="cursor-pointer text-sm">More tags</summary>
          <div className="mt-2">
            <ChipInput label="Words people might ask for" value={extra} onChange={(v) => setTags([...tags.filter((t) => LEVELS.includes(t)), ...v])} placeholder="saree, gym, beach" />
          </div>
        </details>
        {(item.sentCount > 0 || item.unlockCount > 0) && (
          <p className="text-sm">
            Sent {item.sentCount} times, opened by {item.unlockCount}
          </p>
        )}
        {msg && <p role="status" className="text-sm text-fg">{msg}</p>}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {ready && (
            <button type="button" className={item.isLive ? ghost : primary} disabled={busy || (!item.isLive && !caption.trim())} onClick={() => void patch({ isLive: !item.isLive, ...(dirty ? { caption, tags } : {}) })}>
              {item.isLive ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />} {item.isLive ? 'Take offline' : 'Make live'}
            </button>
          )}
          {dirty && (
            <button type="button" className={ghost} disabled={busy} onClick={() => void patch({ caption, tags })}>
              <Save className="size-4" aria-hidden /> Save
            </button>
          )}
          <span className="ml-auto flex">
            {item.type === 'IMAGE' && ready && (
              <button type="button" className="icon-btn" onClick={onMakeVideo} aria-label="Animate this photo" title="Animate this photo">
                <Clapperboard className="size-5" />
              </button>
            )}
            {ready && (
              <button type="button" className="icon-btn" aria-expanded={!!draft} onClick={() => setDraft((d) => (d ? null : emptyDraft))} aria-label="Post it to the feed" title="Post it to the feed">
                <Send className="size-5" />
              </button>
            )}
            <ConfirmButton label="Delete" disabled={busy} ask={item.unlockCount ? 'People who opened it keep it.' : undefined} confirm="Delete" onConfirm={() => void remove()}>
              <Trash2 className="size-5" />
            </ConfirmButton>
          </span>
        </div>
        {draft && (
          <form onSubmit={post} className="flex flex-col gap-3 border-t border-rule pt-4">
            <PostFields draft={draft} onChange={setDraft} />
            <button className={primary} disabled={busy}>
              {draft.publishAt ? 'Schedule' : 'Post now'}
            </button>
          </form>
        )}
      </div>
    </article>
  );
}
