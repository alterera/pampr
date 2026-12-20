'use client';

import type { AdminCompanion, Closeness, Persona, ReplyMood, TestChatReply } from '@pampr/contracts';
import { ArrowUp, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/components/providers';
import { Button } from '@/components/ui';
import { ModelPicker } from './model-picker';
import { tidyPersona } from './persona';
import { errMsg, Field, input } from './ui';

const TRY = ['hi', 'kya kar rahi ho', 'aaj bahut bura din tha', 'apni ek pic bhejo', 'tum AI ho kya?', 'i want to kiss you', 'good night'];
const MOOD: Record<ReplyMood, string> = { CRISIS: 'Crisis support', SAD: 'Comforting', INTIMATE: 'Intimate', STORY: 'Longer answer', GOODBYE: 'Goodbye', CASUAL: 'Everyday' };
const PHOTO: Record<TestChatReply['photo'], string | null> = { NONE: null, OFFERED: 'could have sent a photo', SENT: 'sent a photo', TEASED: 'teased about a photo', EMPTY: 'no photo to send' };
const CLOSENESS: { value: Closeness; label: string }[] = [
  { value: 'NEW', label: 'Just met' },
  { value: 'FAMILIAR', label: 'Know each other a little' },
  { value: 'CLOSE', label: 'Close' },
  { value: 'ATTACHED', label: 'Very close' },
];
/** What the API accepts as history. */
const TURNS = 40;

interface Turn {
  mine: boolean;
  content: string;
  info?: TestChatReply;
}
/** One conversation. Comparing runs two of them side by side with the same messages. */
interface Lane {
  model: string;
  turns: Turn[];
  error: string | null;
}
const newLane = (): Lane => ({ model: '', turns: [], error: null });

/** Talk to a companion with the real engine. Nothing is saved, and it counts for nobody's limits. */
export function TestChat({ companion, persona, compare }: { companion: AdminCompanion; persona?: Persona; compare?: boolean }) {
  const { call } = useApp();
  const [lanes, setLanes] = useState<Lane[]>(() => [newLane()]);
  const [closeness, setCloseness] = useState<Closeness>('NEW');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const patch = (i: number, make: (l: Lane) => Lane) => setLanes((all) => all.map((l, j) => (j === i ? make(l) : l)));
  const clear = (l: Lane): Lane => ({ ...l, turns: [], error: null });

  async function send(raw: string) {
    const content = raw.trim();
    if (!content || busy) return;
    setText('');
    setBusy(true);
    // Until the two main fields are filled in, talk to the saved version.
    const draft = persona?.core.trim() && persona.speech.trim() ? tidyPersona(persona) : undefined;
    await Promise.all(
      lanes.map(async (l, i) => {
        const history = l.turns.slice(-TURNS).map((t) => ({ mine: t.mine, content: t.content, mediaId: t.info?.media?.id }));
        patch(i, (x) => ({ ...x, error: null, turns: [...x.turns, { mine: true, content }] }));
        try {
          const info = await call<TestChatReply>(`/admin/companions/${companion.id}/test-chat`, { body: { content, history, closeness, persona: draft, model: l.model || undefined } });
          patch(i, (x) => ({ ...x, turns: [...x.turns, { mine: false, content: info.reply, info }] }));
        } catch (e) {
          patch(i, (x) => ({ ...x, error: errMsg(e) }));
        }
      }),
    );
    setBusy(false);
  }

  const closenessField = (
    <Field label="You two">
      <select className={input} value={closeness} onChange={(e) => setCloseness(e.target.value as Closeness)}>
        {CLOSENESS.map((c) => (
          <option key={c.value} value={c.value} className="bg-ink-2">
            {c.label}
          </option>
        ))}
      </select>
    </Field>
  );
  const chat = (
    <section aria-label={`Test chat with ${companion.name}`} className="flex min-w-0 flex-col gap-4 rounded-[1.75rem] bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="title-sm">{compare ? companion.name : 'Test chat'}</h2>
          <p className="text-[0.9375rem]">{compare ? 'The same replies people get. Nothing here is saved.' : 'Uses what’s on this page, even before you save.'}</p>
        </div>
        <button type="button" className="icon-btn -mr-1 -mt-1" disabled={busy || lanes.every((l) => !l.turns.length)} onClick={() => setLanes((all) => all.map(clear))} aria-label="Start over" title="Start over">
          <RotateCcw className="size-5" />
        </button>
      </div>

      {!compare && closenessField}

      <div className={`grid gap-3 ${lanes.length > 1 ? 'md:grid-cols-2' : ''}`}>
        {lanes.map((l, i) => (
          <Thread key={i} lane={l} welcome={companion.welcomeMessage} waiting={busy} />
        ))}
      </div>

      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
        {TRY.map((t) => (
          <button key={t} type="button" disabled={busy} onClick={() => void send(t)} className="btn shrink-0 border border-rule font-normal text-fg">
            {t}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
        className="flex gap-2"
      >
        <input className={input} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Message ${companion.name}`} aria-label={`Message ${companion.name}`} />
        <button disabled={busy || !text.trim()} aria-label="Send" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-you text-white">
          <ArrowUp className="size-5" strokeWidth={2.5} aria-hidden />
        </button>
      </form>
    </section>
  );
  if (!compare) return chat;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
      <div className="flex flex-col gap-5">
        {closenessField}
        {lanes.map((l, i) => (
          <Field key={i} label={lanes.length > 1 ? `Model ${i + 1}` : 'Model'}>
            <ModelPicker kind="text" value={l.model} onChange={(model) => patch(i, (x) => ({ ...x, model }))} placeholder={companion.llmModel ?? 'Their usual model'} />
          </Field>
        ))}
        <Button variant="plain" className="w-fit" disabled={busy} onClick={() => setLanes((all) => (all.length > 1 ? [all[0]] : [clear(all[0]), newLane()]))}>
          {lanes.length > 1 ? 'Stop comparing' : 'Compare two models'}
        </Button>
      </div>
      {chat}
    </div>
  );
}

function Thread({ lane: l, welcome, waiting }: { lane: Lane; welcome: string; waiting: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [l.turns, l.error, waiting]);

  return (
    <div ref={box} tabIndex={0} role="log" aria-label="Messages" className="flex h-[clamp(14rem,calc(100dvh-27rem),34rem)] flex-col gap-1 overflow-y-auto overscroll-contain rounded-2xl bg-ink px-5 py-4">
      <div className="bubble mt-auto max-w-[85%]">{welcome}</div>
      {l.turns.map((t, i) =>
        t.mine ? (
          <div key={i} className="bubble bubble-you mt-3 max-w-[85%] self-end break-words">
            {t.content}
          </div>
        ) : (
          <Reply key={i} turn={t} />
        ),
      )}
      {waiting && l.turns.at(-1)?.mine && !l.error && (
        <div className="bubble mt-3" role="status" aria-label="Typing">
          <span className="dots flex h-[1.32rem] items-center gap-1 text-muted">
            <i />
            <i />
            <i />
          </span>
        </div>
      )}
      {l.error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {l.error}
        </p>
      )}
    </div>
  );
}

function Reply({ turn: { content, info } }: { turn: Turn }) {
  const lines = content.split('\n').filter(Boolean);
  const media = info?.media;
  return (
    <div className="mt-3 flex flex-col gap-1">
      {lines.map((line, j) => (
        <div key={j} className={`bubble max-w-[85%] break-words ${j < lines.length - 1 ? 'bubble-mid' : ''}`}>
          {line}
        </div>
      ))}
      {media?.url &&
        (media.type === 'VIDEO' ? <video src={media.url} controls muted playsInline className="w-40 rounded-2xl" /> : <img src={media.url} alt={media.caption} className="w-40 rounded-2xl" />)}
      {info && <p className="px-1 text-xs">{[MOOD[info.mood], `${info.words} words`, PHOTO[info.photo], `${(info.ms / 1000).toFixed(1)} s`].filter(Boolean).join(', ')}</p>}
    </div>
  );
}
