'use client';
/* eslint-disable @next/next/no-img-element -- media comes from Supabase Storage URLs */

import { Coins, ImagePlus, Plus, Save, Trash2, Upload } from 'lucide-react';
import { use, useCallback, useEffect, useState, type FormEvent } from 'react';
import { browser } from 'react-dom';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { AiSettingsAdmin } from '@/components/admin/ai-settings';
import { BillingAdmin } from '@/components/admin/billing-admin';
import { MediaLibrary } from '@/components/admin/media-library';
import { ModelPicker } from '@/components/admin/model-picker';
import { Card, errMsg, Field, ghost, input, primary } from '@/components/admin/ui';
import type { AdminCategory, AdminCompanion, PostView, Visibility } from '@pampr/contracts';

type Tab = 'companions' | 'media' | 'ai' | 'billing';
const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: 'companions', label: 'Companions', hint: 'Profiles, personas, posts and test credits.' },
  { id: 'media', label: 'Media', hint: 'Photos and videos companions send in chat: generate, upload, review.' },
  { id: 'ai', label: 'AI models', hint: 'Which NanoGPT models power chat, memory and media.' },
  { id: 'billing', label: 'Billing', hint: 'Premium pricing, media allowance, promo codes and subscriptions.' },
];

export function AdminClient() {
  use(browser('Admin depends on the signed-in session.'));
  return (
    <AppShell>
      <Admin />
    </AppShell>
  );
}

function Admin() {
  const { me, call } = useApp();
  const [companions, setCompanions] = useState<AdminCompanion[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('companions');

  const load = useCallback(
    () =>
      call<AdminCompanion[]>('/admin/companions')
        .then((list) => {
          setCompanions(list);
          setSelectedId((s) => s ?? list[0]?.id ?? 'new');
        })
        .catch((e: unknown) => setError(errMsg(e))),
    [call],
  );

  useEffect(() => {
    if (me?.role === 'ADMIN') void load();
  }, [me?.role, load]);

  if (!me) return null;
  if (me.role !== 'ADMIN')
    return (
      <p className="rounded-xl bg-white/5 p-6 text-sm text-zinc-300">
        This page is for admins only. Add your email to <code className="text-rose-300">ADMIN_EMAILS</code> in the backend env before your first sign-in.
      </p>
    );

  const selected = companions?.find((c) => c.id === selectedId) ?? null;
  const picker = (allowNew: boolean) => (
    <Card
      title="Companions"
      action={
        allowNew && (
          <button className={ghost} onClick={() => setSelectedId('new')}>
            <Plus className="size-4" /> New
          </button>
        )
      }
    >
      <div className="flex flex-wrap gap-2">
        {companions?.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelectedId(c.id)}
            className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm ${selectedId === c.id ? 'border-rose-500 bg-rose-500/10 text-white' : 'border-white/10 text-zinc-300 hover:bg-white/5'}`}
          >
            {c.profilePhotoUrl ? <img src={c.profilePhotoUrl} alt="" className="size-7 rounded-full object-cover" /> : <span className="size-7 rounded-full bg-zinc-700" />}
            {c.name}
            <span className="text-xs text-zinc-500">{c._count?.posts ?? 0} posts</span>
            {!c.isActive && <span className="text-xs text-amber-400">hidden</span>}
          </button>
        ))}
      </div>
    </Card>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Admin</h1>
        <p className="text-sm text-zinc-400">{TABS.find((t) => t.id === tab)!.hint}</p>
      </div>
      <div role="tablist" aria-label="Admin sections" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-white/10 bg-white/5 p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${tab === t.id ? 'bg-white text-zinc-900' : 'text-zinc-300 hover:text-white'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {error && <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>}
      {tab === 'billing' ? (
        <BillingAdmin />
      ) : tab === 'ai' ? (
        <AiSettingsAdmin />
      ) : tab === 'media' ? (
        <>
          {picker(false)}
          {selected ? <MediaLibrary key={selected.id} companion={selected} /> : <p className="text-sm text-zinc-400">Pick a companion.</p>}
        </>
      ) : (
        <>
          <GrantCredits defaultEmail={me.email} />
          {picker(true)}

          {selectedId === 'new' && (
            <CompanionForm
              key="new"
              onSaved={async (c) => {
                await load();
                setSelectedId(c.id);
              }}
            />
          )}
          {selected && (
            <>
              <PhotoUploader key={`photo-${selected.id}`} companion={selected} onSaved={load} />
              <PostManager key={`posts-${selected.id}`} companion={selected} onChanged={load} />
              <CompanionForm key={`form-${selected.id}`} existing={selected} onSaved={load} />
            </>
          )}
        </>
      )}
    </div>
  );
}

function GrantCredits({ defaultEmail }: { defaultEmail: string }) {
  const { call, refreshMe } = useApp();
  const [email, setEmail] = useState(defaultEmail);
  const [amount, setAmount] = useState(500);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await call<{ email: string; granted: number; balance: number }>('/admin/credits/grant', { body: { email, amount } });
      setMsg(`Granted ${r.granted} credits to ${r.email}. New balance: ${r.balance}`);
      await refreshMe();
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Grant test credits">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="User email">
            <input className={input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        </div>
        <div className="sm:w-32">
          <Field label="Credits">
            <input className={input} type="number" min={1} required value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
          </Field>
        </div>
        <button className={primary} disabled={busy}>
          <Coins className="size-4" /> Grant
        </button>
      </form>
      {msg && <p className="mt-3 text-sm text-zinc-300">{msg}</p>}
      <p className="mt-2 text-xs text-zinc-500">Recorded in the ledger as ADMIN_ADJUST. For testing and support.</p>
    </Card>
  );
}

const emptyForm = {
  name: '',
  age: 21,
  gender: 'Female',
  city: '',
  languages: 'Hinglish, Hindi, English',
  tags: '',
  bio: '',
  systemPrompt: '',
  welcomeMessage: '',
  icebreakers: ['', '', ''],
  temperature: 0.9,
  topP: 0.95,
  maxTokens: 400,
  llmModel: '',
  isActive: true,
  categoryIds: [] as string[],
};

function CompanionForm({ existing, onSaved }: { existing?: AdminCompanion; onSaved: (c: AdminCompanion) => void | Promise<void> }) {
  const { call } = useApp();
  const [f, setF] = useState(() =>
    existing
      ? {
          ...emptyForm,
          ...existing,
          languages: existing.languages.join(', '),
          tags: existing.tags.join(', '),
          icebreakers: [...existing.icebreakers, '', '', ''].slice(0, 3),
          llmModel: existing.llmModel ?? '',
        }
      : emptyForm,
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const body = {
      name: f.name,
      age: Number(f.age),
      gender: f.gender,
      city: f.city,
      languages: list(f.languages),
      tags: list(f.tags),
      bio: f.bio,
      systemPrompt: f.systemPrompt,
      welcomeMessage: f.welcomeMessage,
      icebreakers: f.icebreakers,
      temperature: Number(f.temperature),
      topP: Number(f.topP),
      maxTokens: Number(f.maxTokens),
      llmModel: f.llmModel || null,
      isActive: f.isActive,
      categoryIds: f.categoryIds,
    };
    try {
      const saved = existing
        ? await call<AdminCompanion>(`/admin/companions/${existing.id}`, { method: 'PATCH', body })
        : await call<AdminCompanion>('/admin/companions', { body });
      setMsg('Saved');
      await onSaved(saved);
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={existing ? `Edit ${existing.name}` : 'New companion'}>
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Name">
          <input className={input} required value={f.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Age" hint="Must be 18+">
            <input className={input} type="number" min={18} required value={f.age} onChange={(e) => set('age', Number(e.target.value))} />
          </Field>
          <Field label="Gender">
            <input className={input} required value={f.gender} onChange={(e) => set('gender', e.target.value)} />
          </Field>
        </div>
        <Field label="City / region">
          <input className={input} required value={f.city} onChange={(e) => set('city', e.target.value)} />
        </Field>
        <Field label="Languages" hint="Comma separated">
          <input className={input} required value={f.languages} onChange={(e) => set('languages', e.target.value)} />
        </Field>
        <Field label="Tags" hint="Comma separated">
          <input className={input} value={f.tags} onChange={(e) => set('tags', e.target.value)} />
        </Field>
        <Field label="Visible in app">
          <select className={input} value={f.isActive ? 'yes' : 'no'} onChange={(e) => set('isActive', e.target.value === 'yes')}>
            <option value="yes">Active</option>
            <option value="no">Hidden</option>
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Categories" hint="Drives the Discover filter pills. “Creators” puts this companion in the “Chat with Pampr Creators” row.">
            <CategoryPicker value={f.categoryIds} onChange={(v) => set('categoryIds', v)} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Public bio">
            <textarea className={input} rows={2} required maxLength={500} value={f.bio} onChange={(e) => set('bio', e.target.value)} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="System prompt (private)" hint="Never shown to users. Defines personality, language and boundaries.">
            <textarea className={`${input} font-mono text-xs`} rows={8} required value={f.systemPrompt} onChange={(e) => set('systemPrompt', e.target.value)} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Welcome message">
            <input className={input} required value={f.welcomeMessage} onChange={(e) => set('welcomeMessage', e.target.value)} />
          </Field>
        </div>
        {f.icebreakers.map((ib, i) => (
          <Field key={i} label={`Icebreaker ${i + 1}`}>
            <input className={input} required value={ib} onChange={(e) => set('icebreakers', f.icebreakers.map((x, j) => (j === i ? e.target.value : x)))} />
          </Field>
        ))}
        <div className="sm:col-span-2">
          <Field label="Chat model" hint="Leave empty to use the default chat model (AI models tab). Pick an 18+ capable model for explicit personas.">
            <ModelPicker kind="text" value={f.llmModel} onChange={(v) => set('llmModel', v)} placeholder="Use default chat model" />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <Field label="Temperature">
            <input className={input} type="number" step="0.05" min={0} max={2} value={f.temperature} onChange={(e) => set('temperature', Number(e.target.value))} />
          </Field>
          <Field label="Top-p">
            <input className={input} type="number" step="0.01" min={0.01} max={1} value={f.topP} onChange={(e) => set('topP', Number(e.target.value))} />
          </Field>
          <Field label="Max tokens">
            <input className={input} type="number" min={32} max={4096} value={f.maxTokens} onChange={(e) => set('maxTokens', Number(e.target.value))} />
          </Field>
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button className={primary} disabled={busy}>
            <Save className="size-4" /> {existing ? 'Save changes' : 'Create companion'}
          </button>
          {msg && <span className="text-sm text-zinc-300">{msg}</span>}
        </div>
      </form>
    </Card>
  );
}

function CategoryPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { call } = useApp();
  const [cats, setCats] = useState<AdminCategory[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    call<AdminCategory[]>('/admin/categories').then(setCats).catch((e: unknown) => setErr(errMsg(e)));
  }, [call]);

  if (err) return <p className="text-sm text-red-300">{err}</p>;
  if (!cats) return <div className="h-9 animate-pulse rounded-full bg-white/5" />;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Categories">
      {cats.map((c) => {
        const on = value.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])}
            className={`rounded-full border px-3 py-1.5 text-sm transition ${
              on ? 'border-rose-500 bg-rose-500/20 text-rose-100' : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25'
            } ${c.isActive ? '' : 'opacity-50'}`}
            title={c.isActive ? c.description ?? undefined : 'Inactive category (hidden in the app)'}
          >
            {c.name}
          </button>
        );
      })}
    </div>
  );
}

function PhotoUploader({ companion, onSaved }: { companion: AdminCompanion; onSaved: () => void | Promise<void> }) {
  const { call } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function upload(kind: 'profile' | 'cover' | 'reference', file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    setMsg(null);
    const form = new FormData();
    form.append('file', file);
    try {
      await call(`/admin/companions/${companion.id}/photo?kind=${kind}`, { form });
      await onSaved();
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card title={`${companion.name}: photos`}>
      <div className="flex flex-col gap-4 sm:flex-row">
        {(['profile', 'cover', 'reference'] as const).map((kind) => {
          const url = { profile: companion.profilePhotoUrl, cover: companion.coverPhotoUrl, reference: companion.referenceSheetUrl }[kind];
          return (
            <label
              key={kind}
              title={kind === 'reference' ? 'Character reference for AI-generated media (face/body). Not shown to users.' : undefined}
              className={`group relative flex cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-white/20 bg-white/5 ${kind === 'cover' ? 'h-32 flex-1' : 'size-32'}`}
            >
              {url ? <img src={url} alt={kind} className={`absolute inset-0 size-full ${kind === 'reference' ? 'object-contain' : 'object-cover'}`} /> : null}
              <span className="relative flex items-center gap-1 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
                {busy === kind ? 'Uploading…' : <><ImagePlus className="size-3.5" /> {kind}</>}
              </span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => upload(kind, e.target.files?.[0])} />
            </label>
          );
        })}
      </div>
      {msg && <p className="mt-3 text-sm text-red-300">{msg}</p>}
    </Card>
  );
}

function PostManager({ companion, onChanged }: { companion: AdminCompanion; onChanged: () => void | Promise<void> }) {
  const { call } = useApp();
  const [posts, setPosts] = useState<PostView[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('SOFT_LOCKED');
  const [price, setPrice] = useState(20);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    call<PostView[]>(`/admin/companions/${companion.id}/posts`).then(setPosts).catch((e) => setMsg(errMsg(e)));
  }, [call, companion.id]);

  useEffect(load, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return setMsg('Choose an image first');
    setBusy(true);
    setMsg(null);
    const form = new FormData();
    form.append('file', file);
    form.append('caption', caption);
    form.append('visibility', visibility);
    form.append('unlockPrice', String(visibility === 'FREE' ? 0 : price));
    try {
      await call(`/admin/companions/${companion.id}/posts`, { form });
      setFile(null);
      setCaption('');
      (e.target as HTMLFormElement).reset();
      load();
      await onChanged();
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: PostView) {
    const warn = p.unlockCount ? `\n\n${p.unlockCount} user(s) unlocked this post and will lose access.` : '';
    if (!window.confirm(`Delete this post?${warn}`)) return;
    try {
      await call(`/admin/posts/${p.id}`, { method: 'DELETE' });
      load();
      await onChanged();
    } catch (e) {
      setMsg(errMsg(e));
    }
  }

  const freeShare = posts?.length ? Math.round((posts.filter((p) => p.visibility === 'FREE').length / posts.length) * 100) : 0;

  return (
    <Card title={`${companion.name}: posts`} action={posts && <span className="text-xs text-zinc-500">{posts.length} posts · {freeShare}% free (target ~30%)</span>}>
      <form onSubmit={submit} className="mb-5 grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
        <Field label="Image" hint="JPEG/PNG/WebP, max 15 MB. Locked posts get an automatic blurred preview.">
          <input className={input} type="file" accept="image/*" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
        <Field label="Caption">
          <input className={input} value={caption} onChange={(e) => setCaption(e.target.value)} />
        </Field>
        <Field label="Visibility">
          <select className={input} value={visibility} onChange={(e) => setVisibility(e.target.value as Visibility)}>
            <option value="FREE">Free</option>
            <option value="SOFT_LOCKED">Soft locked (lighter blur)</option>
            <option value="HARD_LOCKED">Hard locked (heavy blur)</option>
          </select>
        </Field>
        <Field label="Unlock price (credits)">
          <input className={input} type="number" min={1} disabled={visibility === 'FREE'} value={visibility === 'FREE' ? 0 : price} onChange={(e) => setPrice(Number(e.target.value))} />
        </Field>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button className={primary} disabled={busy}>
            <Upload className="size-4" /> {busy ? 'Uploading & blurring…' : 'Upload post'}
          </button>
          {msg && <span className="text-sm text-red-300">{msg}</span>}
        </div>
      </form>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {posts?.map((p) => (
          <div key={p.id} className="group relative aspect-[4/5] overflow-hidden rounded-lg bg-zinc-800">
            <img src={p.previewUrl ?? ''} alt={p.caption} className="size-full object-cover" />
            <div className="absolute inset-x-0 top-0 flex items-center justify-between p-1.5">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${p.visibility === 'FREE' ? 'bg-emerald-500 text-white' : p.visibility === 'SOFT_LOCKED' ? 'bg-amber-400 text-zinc-900' : 'bg-rose-600 text-white'}`}>
                {p.visibility === 'FREE' ? 'FREE' : `${p.visibility === 'SOFT_LOCKED' ? 'SOFT' : 'HARD'} · ${p.unlockPrice}`}
              </span>
              <button onClick={() => remove(p)} className="rounded-full bg-black/60 p-1 text-zinc-200 opacity-0 transition hover:text-red-400 group-hover:opacity-100" aria-label="Delete post">
                <Trash2 className="size-3.5" />
              </button>
            </div>
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 p-1.5 text-[10px] text-zinc-200">
              <p className="truncate">{p.caption || '—'}</p>
              <p className="text-zinc-400">{p.unlockCount ?? 0} unlocks</p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
