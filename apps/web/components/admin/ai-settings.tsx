'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Notice } from '@/components/ui';
import type { AiSettings } from '@pampr/contracts';
import { ModelPicker } from './model-picker';
import { Card, errMsg, Field, SaveBar } from './ui';

const toDraft = (s: AiSettings | null) => ({
  chatModel: s?.chatModel ?? '',
  crisisModel: s?.crisisModel ?? '',
  summaryModel: s?.summaryModel ?? '',
  imageModel: s?.imageModel ?? '',
  videoModel: s?.videoModel ?? '',
});

/** Admin → AI models: which NanoGPT models Pampr uses by default. */
export function AiSettingsAdmin() {
  const { call, toast } = useApp();
  const [s, setS] = useState<AiSettings | null>(null);
  const [draft, setDraft] = useState(() => toDraft(null));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<AiSettings>('/admin/ai/settings')
      .then((v) => {
        setS(v);
        setDraft(toDraft(v));
      })
      .catch((e: unknown) => setError(errMsg(e)));
  }, [call]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const v = await call<AiSettings>('/admin/ai/settings', { method: 'PATCH', body: draft });
      setS(v);
      setDraft(toDraft(v));
      toast('Saved. New messages use these models right away.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  if (!s) return error ? <Notice>{error}</Notice> : <div className="wait h-64" />;
  const set = (k: keyof typeof draft) => (v: string) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <form onSubmit={save} className="flex flex-col gap-8">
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
      <Card title="Photos and videos">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Image model" hint="Must accept reference images so companions keep the same face.">
            <ModelPicker kind="image" value={draft.imageModel} onChange={set('imageModel')} onlyReference />
          </Field>
          <Field label="Video model" hint="Image-to-video: a library photo becomes the first frame.">
            <ModelPicker kind="video" value={draft.videoModel} onChange={set('videoModel')} onlyReference />
          </Field>
        </div>
      </Card>
      <SaveBar dirty={JSON.stringify(draft) !== JSON.stringify(toDraft(s))} busy={busy} error={error} onReset={() => setDraft(toDraft(s))} />
    </form>
  );
}
