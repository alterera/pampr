'use client';

import { Clapperboard, Eye, EyeOff, ImagePlus, Save, Send, Sparkles, Trash2, Upload, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import type { AdminCompanion, AdminMedia, AiSettings } from '@pampr/contracts';
import { ModelPicker, useCatalog } from './model-picker';
import { emptyDraft, PostFields, type PostDraft } from './posts';
import { Card, errMsg, Field, fromLocalInput, ghost, input, primary } from './ui';

/** Admin → Media: a companion's photo/video library. Generate or upload → review → go live. */
export function MediaLibrary({ companion }: { companion: AdminCompanion }) {
  const { call } = useApp();
  const [items, setItems] = useState<AdminMedia[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // "Video" on a photo card remounts the generator in video mode with that photo as the first frame.
  const [videoRequest, setVideoRequest] = useState<{ id: string; n: number } | null>(null);
  const generatorRef = useRef<HTMLDivElement>(null);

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
  const generating = items?.filter((m) => m.status === 'GENERATING').map((m) => m.id) ?? [];
  const generatingKey = generating.join(',');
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

  const upsert = (m: AdminMedia | AdminMedia[]) => {
    const list = Array.isArray(m) ? m : [m];
    setItems((xs) => {
      const rest = (xs ?? []).filter((x) => !list.some((n) => n.id === x.id));
      return [...list, ...rest];
    });
  };

  const readyImages = (items ?? []).filter((m) => m.type === 'IMAGE' && m.status === 'READY');
  const live = (items ?? []).filter((m) => m.isLive).length;

  return (
    <div className="flex flex-col gap-6">
      {!companion.referenceSheetUrl && (
        <p className="rounded-2xl border border-warn/30 bg-warn/15 p-4 text-sm text-warn">
          Tip: upload a <b>reference sheet</b> for {companion.name} (Companions tab → photos) so generated photos keep the same face. Until then the profile photo is used.
        </p>
      )}
      <div ref={generatorRef}>
        <Generator key={videoRequest?.n ?? 0} companion={companion} readyImages={readyImages} initialSource={videoRequest?.id ?? null} onCreated={upsert} />
      </div>
      <Card
        title={`${companion.name}: library`}
        action={
          items && (
            <span className="text-xs text-muted">
              {items.length} items · {live} live
            </span>
          )
        }
      >
        <UploadRow companionId={companion.id} onCreated={upsert} />
        {error && <p className="mt-3 text-sm text-bad">{error}</p>}
        {!items ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="aspect-[4/5] wait" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-card p-6 text-center text-sm text-muted">No media yet. Generate or upload the first photo above.</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((m) => (
              <MediaCard
                key={m.id}
                item={m}
                onChange={upsert}
                onRemoved={(id) => setItems((xs) => xs?.filter((x) => x.id !== id) ?? xs)}
                onMakeVideo={() => {
                  setVideoRequest((r) => ({ id: m.id, n: (r?.n ?? 0) + 1 }));
                  generatorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              />
            ))}
          </div>
        )}
      </Card>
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
        setMsg(`${created.length} photo${created.length === 1 ? '' : 's'} added as drafts. Review below, then make them live.`);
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
    <Card title="Generate with NanoGPT">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div role="tablist" className="flex w-fit gap-1 rounded-full border border-rule bg-card p-1">
          {(['image', 'video'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setModel('');
              }}
              className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${mode === m ? 'bg-white text-ink' : 'text-fg hover:text-white'}`}
            >
              {m === 'image' ? <ImagePlus className="size-4" /> : <Clapperboard className="size-4" />} {m === 'image' ? 'Photos' : 'Video'}
            </button>
          ))}
        </div>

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
            {busy ? <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Wand2 className="size-4" />}
            {busy ? (mode === 'image' ? 'Generating… (up to a minute)' : 'Starting…') : mode === 'image' ? 'Generate photos' : 'Generate video'}
          </button>
          {msg && <span className="text-sm text-fg">{msg}</span>}
        </div>
      </form>
    </Card>
  );
}

// ---------- Upload ----------

function UploadRow({ companionId, onCreated }: { companionId: string; onCreated: (m: AdminMedia) => void }) {
  const { call } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [poster, setPoster] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const isVideo = file?.type.startsWith('video/');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setMsg(null);
    const form = new FormData();
    form.append('file', file);
    if (isVideo && poster) form.append('poster', poster);
    form.append('caption', caption);
    try {
      onCreated(await call<AdminMedia>(`/admin/companions/${companionId}/media`, { form }));
      setFile(null);
      setPoster(null);
      setCaption('');
      setMsg('Uploaded as a draft.');
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-dashed border-rule bg-card p-4 sm:flex-row sm:items-end">
      <Field label="Upload photo or video" hint="JPEG/PNG/WebP, or MP4/WebM up to 50 MB">
        <input type="file" accept="image/*,video/mp4,video/webm,video/quicktime" className="text-sm text-fg file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-white" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </Field>
      {isVideo && (
        <Field label="Poster (optional)" hint="Shown blurred while locked">
          <input type="file" accept="image/*" className="text-sm text-fg file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-white" onChange={(e) => setPoster(e.target.files?.[0] ?? null)} />
        </Field>
      )}
      <div className="flex-1">
        <Field label="Caption">
          <input className={input} maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="What it shows" />
        </Field>
      </div>
      <button className={ghost} disabled={!file || busy}>
        <Upload className="size-4" /> {busy ? 'Uploading…' : 'Upload'}
      </button>
      {msg && <span className="text-sm text-fg">{msg}</span>}
    </form>
  );
}

// ---------- Card ----------

function MediaCard({ item, onChange, onRemoved, onMakeVideo }: { item: AdminMedia; onChange: (m: AdminMedia) => void; onRemoved: (id: string) => void; onMakeVideo: () => void }) {
  const { call } = useApp();
  const [caption, setCaption] = useState(item.caption);
  const [tags, setTags] = useState(item.tags.join(', '));
  const [draft, setDraft] = useState<PostDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = caption !== item.caption || tags !== item.tags.join(', ');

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
    if (!window.confirm(item.unlockCount ? 'People have opened this. It will be taken offline, and they can still see it.' : 'Delete this item for good?')) return;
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

  const tagList = () => tags.split(',').map((t) => t.trim()).filter(Boolean);
  const badge =
    item.status === 'GENERATING'
      ? { text: 'Generating…', tone: 'bg-white text-ink' }
      : item.status === 'FAILED'
        ? { text: 'Failed', tone: 'bg-bad text-ink' }
        : item.isLive
          ? { text: 'Live', tone: 'bg-ok text-ink' }
          : { text: 'Draft', tone: 'bg-ink text-fg' };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-rule bg-card">
      <div className="relative aspect-[4/5] bg-card">
        {item.status === 'READY' && item.mediaUrl ? (
          item.type === 'VIDEO' ? (
            <video src={item.mediaUrl} poster={item.previewUrl ?? undefined} controls muted playsInline className="size-full object-cover" />
          ) : (
            <a href={item.mediaUrl} target="_blank" rel="noreferrer">
              <img src={item.mediaUrl} alt={item.caption} className="size-full object-cover" />
            </a>
          )
        ) : item.previewUrl ? (
          <img src={item.previewUrl} alt="" className="size-full object-cover opacity-60" />
        ) : null}
        {item.status === 'GENERATING' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="size-8 animate-spin rounded-full border-2 border-white border-t-transparent" />
          </div>
        )}
        <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-semibold ${badge.tone}`}>{badge.text}</span>
        <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
          {item.type === 'VIDEO' ? <Clapperboard className="size-3" /> : <ImagePlus className="size-3" />}
          {item.source === 'GENERATED' ? <Sparkles className="size-3" /> : null}
        </span>
      </div>

      <div className="flex flex-col gap-2 p-3">
        {item.status === 'FAILED' && <p className="text-xs text-bad">{item.error}</p>}
        <input className={`${input} py-1.5`} value={caption} maxLength={300} onChange={(e) => setCaption(e.target.value)} placeholder="Caption (required to go live)" />
        <input className={`${input} py-1.5`} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="tags, comma, separated" />
        <p className="text-xs text-muted">
          {item.sentCount} sent · {item.unlockCount} opened{item.model ? ` · ${item.model}` : ''}
        </p>
        {item.prompt && <p className="line-clamp-2 text-xs text-muted" title={item.prompt}>“{item.prompt}”</p>}
        <div className="flex flex-wrap items-center gap-2">
          {dirty && (
            <button className={`${primary} px-3 py-1.5 text-xs`} disabled={busy} onClick={() => patch({ caption, tags: tagList() })}>
              <Save className="size-3.5" /> Save
            </button>
          )}
          {item.status === 'READY' && (
            <button
              className={`${ghost} px-3 py-1.5 text-xs`}
              disabled={busy}
              onClick={() => patch({ isLive: !item.isLive, ...(dirty ? { caption, tags: tagList() } : {}) })}
            >
              {item.isLive ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {item.isLive ? 'Take offline' : 'Make live'}
            </button>
          )}
          {item.type === 'IMAGE' && item.status === 'READY' && (
            <button className={`${ghost} px-3 py-1.5 text-xs`} onClick={onMakeVideo} title="Animate this photo">
              <Clapperboard className="size-3.5" /> Video
            </button>
          )}
          {item.status === 'READY' && (
            <button className={`${ghost} px-3 py-1.5 text-xs`} aria-expanded={!!draft} onClick={() => setDraft((d) => (d ? null : emptyDraft))}>
              <Send className="size-3.5" /> Post
            </button>
          )}
          <button className="icon-btn ml-auto text-muted" disabled={busy} onClick={remove} aria-label="Delete">
            <Trash2 className="size-4" />
          </button>
        </div>
        {draft && (
          <form onSubmit={post} className="flex flex-col gap-3 border-t border-rule pt-3">
            <PostFields draft={draft} onChange={setDraft} />
            <button className={primary} disabled={busy}>
              {draft.publishAt ? 'Schedule' : 'Post now'}
            </button>
          </form>
        )}
        {msg && <p className="text-sm text-fg">{msg}</p>}
      </div>
    </div>
  );
}
