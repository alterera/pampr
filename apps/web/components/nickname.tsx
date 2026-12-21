'use client';

import { useState, type FormEvent } from 'react';
import { Modal } from './modal';
import { errorText, useApp } from './providers';
import { Button, Notice } from './ui';

/** The name others see in live rooms, so nobody's email or real name shows up there. */
export function NicknameDialog({ onClose }: { onClose: () => void }) {
  const { me, call, patchMe, toast } = useApp();
  const [name, setName] = useState(me?.nickname ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const nickname = name.trim();
      await call('/me', { method: 'PATCH', body: { nickname } });
      patchMe({ nickname });
      toast(`You’re ${nickname} in live rooms.`);
      onClose();
    } catch (err) {
      setError(errorText(err).replace(/^nickname: /, ''));
      setBusy(false);
    }
  }

  return (
    <Modal title="Your name in live rooms" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-5">
        <h2 className="title-sm pr-12">What should the room call you?</h2>
        <label className="flex flex-col gap-2 text-fg">
          Nickname
          <input data-focus required minLength={2} maxLength={20} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className="field" />
          <span className="text-sm text-muted">Everyone in the room sees it, so don’t use your full name.</span>
        </label>
        {error && <Notice>{error}</Notice>}
        <Button type="submit" busy={busy}>
          Save
        </Button>
      </form>
    </Modal>
  );
}
