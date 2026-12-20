'use client';

import type { AdminCompanion, Persona } from '@pampr/contracts';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Button, Segmented, Toggle } from '@/components/ui';
import { BLANK_PERSONA, tidyPersona } from './persona';
import { TestChat } from './test-chat';
import { Card, errMsg, Field, input, SaveBar } from './ui';

/** Grows with its text, so nothing hides behind a second scrollbar. */
const area = `${input} field-sizing-content max-h-[70dvh]`;

const ADDRESS = [
  { value: 'tum', label: 'tum' },
  { value: 'aap', label: 'aap' },
  { value: 'tu', label: 'tu' },
] as const;

interface TextField {
  key: 'core' | 'hidden' | 'wants' | 'life' | 'loves' | 'hates' | 'comfort' | 'intimacy' | 'never';
  label: string;
  hint?: string;
  rows?: number;
  max?: number;
  required?: boolean;
}

const WHO: TextField[] = [
  { key: 'core', label: 'Who they are', hint: 'The two or three things you notice first.', rows: 3, required: true },
  { key: 'hidden', label: 'What people see later', hint: 'The side that comes out once they trust someone.' },
  { key: 'wants', label: 'What they want', hint: 'A character who wants something is never boring.' },
];
const LIFE: TextField[] = [
  { key: 'life', label: 'Everyday life', hint: 'Job, home, the people around them. Details make them real.', rows: 4, max: 1000 },
  { key: 'loves', label: 'Loves' },
  { key: 'hates', label: 'Can’t stand' },
];
const MOMENTS: TextField[] = [
  { key: 'comfort', label: 'When someone is sad', hint: 'What changes in how they talk.' },
  { key: 'intimacy', label: 'When it gets intimate', hint: 'Who leads, how fast, how open.', rows: 3, max: 1000 },
  { key: 'never', label: 'They never', hint: 'What would break the character, e.g. “lecture, or agree just to be nice”.' },
];

const PARTS = [
  { value: 'who', label: 'Character' },
  { value: 'text', label: 'How they text' },
  { value: 'examples', label: 'Examples' },
  { value: 'life', label: 'Life' },
  { value: 'moments', label: 'Moments' },
] as const;

/** Who a companion is, field by field, with a chat next to it that already uses what you typed. */
export function Personality({ companion, onSaved }: { companion: AdminCompanion; onSaved: () => Promise<void> }) {
  const { call, toast } = useApp();
  const [saved, setSaved] = useState({ persona: companion.persona, prompt: companion.systemPrompt });
  const [p, setP] = useState(saved.persona);
  const [prompt, setPrompt] = useState(saved.prompt);
  const [part, setPart] = useState<(typeof PARTS)[number]['value']>('who');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(p) !== JSON.stringify(saved.persona) || prompt !== saved.prompt;

  async function save(e: FormEvent) {
    e.preventDefault();
    // These can be in a part that isn't open, where the browser can't point at them.
    if (p && (!p.core.trim() || !p.speech.trim())) {
      setPart(p.core.trim() ? 'text' : 'who');
      setError(p.core.trim() ? '“Voice” is still empty.' : '“Who they are” is still empty.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const c = await call<AdminCompanion>(`/admin/companions/${companion.id}`, { method: 'PATCH', body: { persona: p && tidyPersona(p), systemPrompt: prompt } });
      setSaved({ persona: c.persona, prompt: c.systemPrompt });
      setP(c.persona);
      setPrompt(c.systemPrompt);
      await onSaved();
      toast(`Saved. ${companion.name} talks like this from the next message.`);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }
  function reset() {
    setP(saved.persona);
    setPrompt(saved.prompt);
    setError(null);
  }

  if (!p)
    return (
      <form onSubmit={save} className="flex flex-col gap-6">
        <Card
          title="Still on a plain prompt"
          hint={`${companion.name} runs on one block of text. A personality is easier to change, and gives each companion a voice of their own.`}
          action={<Button onClick={() => setP(BLANK_PERSONA)}>Give them a personality</Button>}
        >
          <Field label="Prompt" hint="Private. Used until they have a personality.">
            <textarea className={area} rows={14} required maxLength={20000} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
          </Field>
        </Card>
        <SaveBar dirty={dirty} busy={busy} error={error} onReset={reset} />
      </form>
    );

  const set = <K extends keyof Persona>(k: K, v: Persona[K]) => setP({ ...p, [k]: v });
  const fields = (list: TextField[]) =>
    list.map(({ key, label, hint, rows = 2, max = 600, required }) => (
      <Field key={key} label={label} hint={hint}>
        <textarea className={area} rows={rows} maxLength={max} required={required} value={p[key]} onChange={(e) => set(key, e.target.value)} />
      </Field>
    ));

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21.5rem]">
      <form onSubmit={save} className="flex min-w-0 flex-col gap-6">
        <div role="group" aria-label="Part" className="no-scrollbar flex gap-6 overflow-x-auto border-b border-rule">
          {PARTS.map((x) => (
            <button
              key={x.value}
              type="button"
              aria-pressed={part === x.value}
              onClick={() => setPart(x.value)}
              className={`min-h-11 shrink-0 cursor-pointer border-b-2 text-[0.9375rem] font-medium transition-colors ${part === x.value ? 'border-red text-fg' : 'border-transparent text-muted hover:text-fg'}`}
            >
              {x.label}
            </button>
          ))}
        </div>
        <div key={part} className="page-in">
          {part === 'who' && (
            <Card title="Character">
              <div className="flex flex-col gap-5">{fields(WHO)}</div>
            </Card>
          )}
          {part === 'text' && (
            <Card title="How they text" hint="Together with the examples, this shapes the replies most.">
              <div className="flex flex-col gap-5">
                <Field label="Voice" hint="Rhythm, language, emojis, habits.">
                  <textarea className={area} rows={3} maxLength={600} required value={p.speech} onChange={(e) => set('speech', e.target.value)} />
                </Field>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[0.9375rem] font-medium text-fg">In Hindi, they call people</span>
                  <Segmented label="In Hindi, they call people" value={p.address} options={ADDRESS} onChange={(v) => set('address', v)} />
                </div>
                <Field label={`Everyday reply: about ${p.replyWords} words at most`} hint="Sad and intimate moments get more room by themselves.">
                  <input type="range" min={5} max={60} value={p.replyWords} onChange={(e) => set('replyWords', Number(e.target.value))} className="h-11 w-full cursor-pointer accent-red" />
                </Field>
              </div>
            </Card>
          )}
          {part === 'examples' && (
            <Card title="Examples" hint="Eight to ten good ones teach more than any description. A new line in the answer is sent as a second message.">
              <ul className="@container flex flex-col gap-5">
                {p.examples.map((x, i) => {
                  const edit = (part: Partial<typeof x>) =>
                    set(
                      'examples',
                      p.examples.map((y, j) => (j === i ? { ...y, ...part } : y)),
                    );
                  return (
                    <li key={i} className="grid grid-cols-[1fr_auto] items-start gap-2 @lg:grid-cols-[2fr_3fr_auto]">
                      <textarea
                        className={area}
                        rows={2}
                        maxLength={300}
                        aria-label={`Example ${i + 1}, they write`}
                        placeholder="They write"
                        value={x.user}
                        onChange={(e) => edit({ user: e.target.value })}
                      />
                      <textarea
                        className={`${area} @max-lg:col-start-1`}
                        rows={2}
                        maxLength={600}
                        aria-label={`Example ${i + 1}, ${companion.name} answers`}
                        placeholder={`${companion.name} answers`}
                        value={x.reply}
                        onChange={(e) => edit({ reply: e.target.value })}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          set(
                            'examples',
                            p.examples.filter((_, j) => j !== i),
                          )
                        }
                        aria-label={`Remove example ${i + 1}`}
                        className="icon-btn text-muted @max-lg:col-start-2 @max-lg:row-start-1"
                      >
                        <Trash2 className="size-5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <Button variant="plain" className="mt-4" disabled={p.examples.length >= 30} onClick={() => set('examples', [...p.examples, { user: '', reply: '' }])}>
                <Plus className="size-4" aria-hidden /> Add an example
              </Button>
            </Card>
          )}
          {part === 'life' && (
            <Card title="Life">
              <div className="flex flex-col gap-5">
                {fields(LIFE)}
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1 text-[0.9375rem] font-medium text-fg">How today is going</legend>
                  <p className="text-sm">One is picked each day, so the morning and the night agree. Write to them: “you slept till noon”.</p>
                  {p.dayMoods.map((m, i) => (
                    <div key={i} className="flex gap-1">
                      <input
                        className={input}
                        maxLength={160}
                        aria-label={`Day ${i + 1}`}
                        value={m}
                        onChange={(e) =>
                          set(
                            'dayMoods',
                            p.dayMoods.map((y, j) => (j === i ? e.target.value : y)),
                          )
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          set(
                            'dayMoods',
                            p.dayMoods.filter((_, j) => j !== i),
                          )
                        }
                        aria-label={`Remove day ${i + 1}`}
                        className="icon-btn text-muted"
                      >
                        <Trash2 className="size-5" />
                      </button>
                    </div>
                  ))}
                  <Button variant="plain" className="mt-1 w-fit" disabled={p.dayMoods.length >= 14} onClick={() => set('dayMoods', [...p.dayMoods, ''])}>
                    <Plus className="size-4" aria-hidden /> Add a day
                  </Button>
                </fieldset>
              </div>
            </Card>
          )}
          {part === 'moments' && (
            <Card title="Moments">
              <div className="flex flex-col gap-5">
                {fields(MOMENTS)}
                <div className="flex items-center justify-between gap-4">
                  <p>
                    <span className="font-medium text-fg">Teases before the first photo.</span> Once per chat. The next answer brings the photo.
                  </p>
                  <Toggle checked={p.teasePhotos} onChange={(v) => set('teasePhotos', v)} label="Teases before the first photo" />
                </div>
              </div>
            </Card>
          )}
        </div>

        {prompt && (
          <p className="text-sm">
            The old plain prompt is kept but not used.{' '}
            <button type="button" onClick={() => setP(null)} className="inline-link cursor-pointer">
              Go back to it
            </button>
          </p>
        )}
        <SaveBar dirty={dirty} busy={busy} error={error} onReset={reset} />
      </form>

      <aside className="xl:sticky xl:top-6">
        <TestChat companion={companion} persona={p} />
      </aside>
    </div>
  );
}
