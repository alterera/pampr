'use client';

import { Save } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import type { AiSettings } from '@pampr/contracts';
import { ModelPicker } from './model-picker';
import { Card, errMsg, Field, primary } from './ui';

/** Admin → AI models: which NanoGPT models Pampr uses by default. */
export function AiSettingsAdmin() {
  const { call } = useApp();
  const [s, setS] = useState<AiSettings | null>(null);
  const [draft, setDraft] = useState({ chatModel: '', crisisModel: '', summaryModel: '', imageModel: '', videoModel: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<AiSettings>('/admin/ai/settings')
      .then((v) => {
        setS(v);
        setDraft({ chatModel: v.chatModel ?? '', crisisModel: v.crisisModel ?? '', summaryModel: v.summaryModel ?? '', imageModel: v.imageModel, videoModel: v.videoModel });
      })
      .catch((e: unknown) => setMsg(errMsg(e)));
  }, [call]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const v = await call<AiSettings>('/admin/ai/settings', { method: 'PATCH', body: draft });
      setS(v);
      setMsg('Saved. New messages use these models right away.');
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  if (!s) return msg ? <p className="rounded-xl bg-bad/10 p-4 text-sm text-bad">{msg}</p> : <div className="h-64 wait" />;
  const set = (k: keyof typeof draft) => (v: string) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <Card title="Chat">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Default chat model" hint="Used by every companion without its own model (set one under Companions, Profile).">
            <ModelPicker kind="text" value={draft.chatModel} onChange={set('chatModel')} placeholder={`Env default: ${s.envChatModel ?? 'not set'}`} />
          </Field>
          <Field label="Crisis model" hint="Answers people who sound at risk. Rare, so a better model costs little. Empty means the default chat model.">
            <ModelPicker kind="text" value={draft.crisisModel} onChange={set('crisisModel')} placeholder="Same as chat model" />
          </Field>
          <Field label="Memory summary model" hint="Writes each chat’s long-term memory. Keep it a TEE model if chats must stay private.">
            <ModelPicker kind="text" value={draft.summaryModel} onChange={set('summaryModel')} placeholder={`Default: ${s.envSummaryModel ?? 'same as chat model'}`} />
          </Field>
        </div>
      </Card>
      <Card title="Media generation">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Image model" hint="Must accept reference images so companions keep the same face.">
            <ModelPicker kind="image" value={draft.imageModel} onChange={set('imageModel')} onlyReference />
          </Field>
          <Field label="Video model" hint="Image-to-video: a library photo becomes the first frame.">
            <ModelPicker kind="video" value={draft.videoModel} onChange={set('videoModel')} onlyReference />
          </Field>
        </div>
      </Card>
      <div className="flex items-center gap-3">
        <button className={primary} disabled={busy || !draft.imageModel || !draft.videoModel}>
          <Save className="size-4" /> Save models
        </button>
        {msg && <span className="text-sm text-fg">{msg}</span>}
      </div>
    </form>
  );
}
