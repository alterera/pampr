'use client';

import { ImagePlus, Plus, Save } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { AiSettingsAdmin } from '@/components/admin/ai-settings';
import { BillingAdmin } from '@/components/admin/billing-admin';
import { MediaLibrary } from '@/components/admin/media-library';
import { ModelPicker } from '@/components/admin/model-picker';
import { Calendar, PostManager } from '@/components/admin/posts';
import { Reports } from '@/components/admin/reports';
import { Card, errMsg, Field, ghost, input, primary } from '@/components/admin/ui';
import { Empty, PageTitle } from '@/components/ui';
import type { AdminCategory, AdminCompanion } from '@pampr/contracts';

type Tab = 'companions' | 'calendar' | 'media' | 'reports' | 'ai' | 'billing';
const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: 'companions', label: 'Companions', hint: 'Profiles, personalities, photos and posts.' },
  { id: 'calendar', label: 'Calendar', hint: 'A week of posts from everyone. Draft it, read it, approve it.' },
  { id: 'media', label: 'Media', hint: 'Photos and videos companions send in chat: generate, upload, review.' },
  { id: 'reports', label: 'Reports', hint: 'What people flagged.' },
  { id: 'ai', label: 'AI models', hint: 'Which NanoGPT models power chat, memory and media.' },
  { id: 'billing', label: 'Billing', hint: 'Premium prices, free limits, promo codes and who has Premium.' },
];

export function Admin() {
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
    return <Empty page title="Admins only">Add your email to ADMIN_EMAILS on the server before your first sign-in.</Empty>;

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
            className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm ${selectedId === c.id ? 'border-red bg-red/15 text-white' : 'border-rule text-fg hover:bg-card'}`}
          >
            {c.profilePhotoUrl ? <img src={c.profilePhotoUrl} alt="" className="size-7 rounded-full object-cover" /> : <span className="size-7 rounded-full bg-card" />}
            {c.name}
            <span className="text-xs text-muted">{c._count?.posts ?? 0} posts</span>
            {!c.isActive && <span className="text-xs text-warn">hidden</span>}
          </button>
        ))}
      </div>
    </Card>
  );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-8 sm:px-8 md:pt-12">
      <PageTitle sub={TABS.find((t) => t.id === tab)!.hint}>Admin</PageTitle>
      <div role="tablist" aria-label="Admin sections" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-rule bg-card p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${tab === t.id ? 'bg-white text-ink' : 'text-fg hover:text-white'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {error && <p className="rounded-xl bg-bad/10 p-4 text-sm text-bad">{error}</p>}
      {tab === 'billing' ? (
        <BillingAdmin />
      ) : tab === 'ai' ? (
        <AiSettingsAdmin />
      ) : tab === 'reports' ? (
        <Reports />
      ) : tab === 'calendar' ? (
        companions && <Calendar companions={companions} />
      ) : tab === 'media' ? (
        <>
          {picker(false)}
          {selected ? <MediaLibrary key={selected.id} companion={selected} /> : <p className="text-sm text-muted">Pick a companion.</p>}
        </>
      ) : (
        <>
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
          <Field label="Moods" hint="The filters people tap in Explore.">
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
          {msg && <span className="text-sm text-fg">{msg}</span>}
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

  if (err) return <p className="text-sm text-bad">{err}</p>;
  if (!cats) return <div className="h-9 wait" />;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Moods">
      {cats.map((c) => {
        const on = value.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])}
            className={`rounded-full border px-3 py-1.5 text-sm transition ${
              on ? 'border-red bg-red/15 text-fg' : 'border-rule bg-card text-fg hover:border-rule'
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
              className={`group relative flex cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-rule bg-card ${kind === 'cover' ? 'h-32 flex-1' : 'size-32'}`}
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
      {msg && <p className="mt-3 text-sm text-bad">{msg}</p>}
    </Card>
  );
}
