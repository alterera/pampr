'use client';

import type { AdminCategory, AdminCompanion } from '@pampr/contracts';
import { ImagePlus, Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Toggle } from '@/components/ui';
import { ModelPicker } from './model-picker';
import { BLANK_PERSONA } from './persona';
import { Card, ChipInput, errMsg, Field, input, SaveBar } from './ui';

const blank = {
  name: '',
  age: 21,
  gender: 'Female',
  city: '',
  languages: ['Hinglish', 'Hindi', 'English'],
  tags: [] as string[],
  bio: '',
  situation: '',
  relationship: '',
  story: '',
  welcomeMessage: '',
  icebreakers: ['', '', ''],
  temperature: 0.9,
  topP: 0.95,
  maxTokens: 400,
  llmModel: '',
  isActive: true,
  categoryIds: [] as string[],
};
type Values = typeof blank;

const valuesOf = (c: AdminCompanion): Values => ({
  name: c.name,
  age: c.age,
  gender: c.gender,
  city: c.city,
  languages: c.languages,
  tags: c.tags,
  bio: c.bio,
  situation: c.situation,
  relationship: c.relationship,
  story: c.story,
  welcomeMessage: c.welcomeMessage,
  icebreakers: [...c.icebreakers, '', '', ''].slice(0, 3),
  temperature: c.temperature,
  topP: c.topP,
  maxTokens: c.maxTokens,
  llmModel: c.llmModel ?? '',
  isActive: c.isActive,
  categoryIds: c.categoryIds,
});

/** What people see on a companion's profile, how a chat opens, and which model answers. */
export function CompanionProfileForm({ existing, onSaved }: { existing?: AdminCompanion; onSaved: (c: AdminCompanion) => void | Promise<void> }) {
  const { call, toast } = useApp();
  const [saved, setSaved] = useState(() => (existing ? valuesOf(existing) : blank));
  const [f, setF] = useState(saved);
  const [core, setCore] = useState('');
  const [speech, setSpeech] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<AdminCompanion | null>(null);
  const set = <K extends keyof Values>(k: K, v: Values[K]) => setF((x) => ({ ...x, [k]: v }));
  const dirty = !created && (JSON.stringify(f) !== JSON.stringify(saved) || !!core || !!speech);

  // Moves on only once the form counts as saved, so nothing asks about unsaved changes.
  useEffect(() => {
    if (created) void onSaved(created);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per created companion
  }, [created]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = { ...f, llmModel: f.llmModel || null };
    try {
      if (existing) {
        const c = await call<AdminCompanion>(`/admin/companions/${existing.id}`, { method: 'PATCH', body });
        setSaved(valuesOf(c));
        setF(valuesOf(c));
        await onSaved(c);
        toast('Saved.');
      } else {
        const c = await call<AdminCompanion>('/admin/companions', { body: { ...body, persona: { ...BLANK_PERSONA, core, speech } } });
        toast(`${c.name} is here. Now give them some depth.`);
        setCreated(c);
      }
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const genders = [...new Set(['Female', 'Male', f.gender])];
  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <Card title="Profile">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Name">
            <input className={input} required maxLength={60} value={f.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Age" hint="18 or older">
              <input className={input} type="number" min={18} max={99} required value={f.age} onChange={(e) => set('age', Number(e.target.value))} />
            </Field>
            <Field label="Gender">
              <select className={input} value={f.gender} onChange={(e) => set('gender', e.target.value)}>
                {genders.map((g) => (
                  <option key={g} className="bg-ink-2">
                    {g}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="City">
            <input className={input} required maxLength={60} value={f.city} onChange={(e) => set('city', e.target.value)} />
          </Field>
          <ChipInput label="Languages" value={f.languages} onChange={(v) => set('languages', v)} max={8} />
          <div className="sm:col-span-2">
            <Field label="Bio" hint="Shown on their profile.">
              <textarea className={input} rows={2} required maxLength={500} value={f.bio} onChange={(e) => set('bio', e.target.value)} />
            </Field>
          </div>
          <ChipInput label="Tags" value={f.tags} onChange={(v) => set('tags', v)} />
          <div className="flex flex-col gap-1.5">
            <span className="text-[0.9375rem] font-medium text-fg">Moods</span>
            <Moods value={f.categoryIds} onChange={(v) => set('categoryIds', v)} />
            <span className="text-sm">The filters people tap on Home.</span>
          </div>
          <div className="flex items-center justify-between gap-4 sm:col-span-2">
            <p>
              <span className="font-medium text-fg">Visible in the app.</span> Nobody can find or open a hidden companion.
            </p>
            <Toggle checked={f.isActive} onChange={(v) => set('isActive', v)} label="Visible in the app" />
          </div>
        </div>
      </Card>

      {!existing && (
        <Card title="Personality, in short" hint="Enough to start talking. You can fill in the rest right after.">
          <div className="flex flex-col gap-5">
            <Field label="Who they are">
              <textarea
                className={input}
                rows={3}
                required
                maxLength={600}
                value={core}
                onChange={(e) => setCore(e.target.value)}
                placeholder="Confident, quick, a terrible tease. Goes soft when someone is honest."
              />
            </Field>
            <Field label="How they text">
              <textarea
                className={input}
                rows={2}
                required
                maxLength={600}
                value={speech}
                onChange={(e) => setSpeech(e.target.value)}
                placeholder="Short Hinglish lines, dares, an emoji now and then."
              />
            </Field>
          </div>
        </Card>
      )}

      <Card title="Their story with you" hint="Written to the person reading it: “you” is them. The companion knows all of this too.">
        <div className="flex flex-col gap-5">
          <Field label="Right now" hint="One line on their card: where you two are as the chat starts.">
            <input
              className={input}
              maxLength={120}
              value={f.situation}
              onChange={(e) => set('situation', e.target.value)}
              placeholder="You’re home late again, and her door across the landing is open."
            />
          </Field>
          <Field label="Who they are to you">
            <input className={input} maxLength={80} value={f.relationship} onChange={(e) => set('relationship', e.target.value)} placeholder="The neighbour across the landing" />
          </Field>
          <Field label="How you met" hint="Three or four sentences, on their profile and at the top of the chat.">
            <textarea className={input} rows={4} maxLength={600} value={f.story} onChange={(e) => set('story', e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card title="First words" hint="What people see before anyone has written. It should follow from the story.">
        <div className="flex flex-col gap-5">
          <Field label="Their opening message">
            <textarea className={input} rows={2} required maxLength={1000} value={f.welcomeMessage} onChange={(e) => set('welcomeMessage', e.target.value)} />
          </Field>
          <fieldset className="grid gap-3 sm:grid-cols-3">
            <legend className="mb-1.5 text-[0.9375rem] font-medium text-fg">Three quick answers to tap</legend>
            {f.icebreakers.map((line, i) => (
              <input
                key={i}
                className={input}
                required
                maxLength={120}
                aria-label={`Quick answer ${i + 1}`}
                value={line}
                onChange={(e) =>
                  set(
                    'icebreakers',
                    f.icebreakers.map((x, j) => (j === i ? e.target.value : x)),
                  )
                }
              />
            ))}
          </fieldset>
        </div>
      </Card>

      <Card title="Model" hint={existing ? 'Compare two models in Test chat before you change this.' : undefined}>
        <div className="flex flex-col gap-5">
          <Field label="Chat model">
            <ModelPicker kind="text" value={f.llmModel} onChange={(v) => set('llmModel', v)} placeholder="The default from AI models" />
          </Field>
          <details>
            <summary className="inline-link w-fit cursor-pointer">Fine-tuning</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Field label="Temperature" hint="Higher is more surprising.">
                <input className={input} type="number" step="0.05" min={0} max={2} value={f.temperature} onChange={(e) => set('temperature', Number(e.target.value))} />
              </Field>
              <Field label="Top-p" hint="0.95 is fine for most models.">
                <input className={input} type="number" step="0.01" min={0.01} max={1} value={f.topP} onChange={(e) => set('topP', Number(e.target.value))} />
              </Field>
              <Field label="Max tokens" hint="A safety net. Length is set in Personality.">
                <input className={input} type="number" min={32} max={4096} value={f.maxTokens} onChange={(e) => set('maxTokens', Number(e.target.value))} />
              </Field>
            </div>
          </details>
        </div>
      </Card>
      <SaveBar dirty={dirty} busy={busy} error={error} onReset={existing ? () => setF(saved) : undefined} label={existing ? 'Save changes' : 'Create companion'} />
    </form>
  );
}

function Moods({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { call } = useApp();
  const [all, setAll] = useState<AdminCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    call<AdminCategory[]>('/admin/categories')
      .then(setAll)
      .catch((e: unknown) => setError(errMsg(e)));
  }, [call]);

  if (error) return <p className="text-sm text-bad">{error}</p>;
  if (!all) return <div className="wait h-11" />;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Moods">
      {all.map((c) => {
        const on = value.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            title={c.description ?? undefined}
            onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])}
            className={`btn ${on ? 'bg-white text-ink' : 'border border-rule text-fg'} ${c.isActive ? '' : 'opacity-50'}`}
          >
            {c.name}
          </button>
        );
      })}
    </div>
  );
}

const PHOTOS = [
  { kind: 'profile', label: 'Profile', hint: 'Everywhere their face shows up.' },
  { kind: 'cover', label: 'Cover', hint: 'Wide, at the top of their profile.' },
  { kind: 'reference', label: 'Reference sheet', hint: 'Face and body from a few angles, so generated photos look like them. Never shown to people.' },
] as const;

export function PhotoUploader({ companion, onSaved }: { companion: AdminCompanion; onSaved: () => Promise<void> }) {
  const { call } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(kind: string, file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    setError(null);
    const form = new FormData();
    form.append('file', file);
    try {
      await call(`/admin/companions/${companion.id}/photo?kind=${kind}`, { form });
      await onSaved();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(null);
    }
  }

  const urls = { profile: companion.profilePhotoUrl, cover: companion.coverPhotoUrl, reference: companion.referenceSheetUrl };
  return (
    <Card title="Photos" hint="The ones on their profile and in chat are under Photos and videos.">
      <div className="grid gap-5 sm:grid-cols-3">
        {PHOTOS.map(({ kind, label, hint }) => (
          <label key={kind} className="flex cursor-pointer flex-col gap-1">
            <span className="relative mb-1 grid aspect-square place-items-center overflow-hidden rounded-3xl border border-rule bg-ink-2 focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-fg">
              {urls[kind] && <img src={urls[kind]} alt="" className={`absolute inset-0 size-full ${kind === 'profile' ? 'object-cover' : 'object-contain'}`} />}
              <span className="glass btn !absolute bottom-3 text-fg">
                {busy === kind ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
                {busy === kind ? 'Uploading' : urls[kind] ? 'Replace' : 'Upload'}
              </span>
              <input type="file" accept="image/*" disabled={!!busy} className="sr-only" onChange={(e) => void upload(kind, e.target.files?.[0])} />
            </span>
            <span className="font-medium text-fg">{label}</span>
            <span className="text-sm">{hint}</span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-4 text-bad">
          {error}
        </p>
      )}
    </Card>
  );
}
