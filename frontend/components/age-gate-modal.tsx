'use client';

import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { Modal } from './modal';

export function AgeGateModal({ open, onCancel, onConfirmed }: { open: boolean; onCancel: () => void; onConfirmed: () => void | Promise<void> }) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const { data } = await supabase.auth.getSession();
      await api('/me/confirm-age', { method: 'POST', token: data.session?.access_token });
      await onConfirmed();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not confirm. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onCancel}>
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="rounded-full bg-rose-500/15 p-3 text-rose-400">
          <ShieldCheck className="size-7" />
        </div>
        <h2 className="text-xl font-semibold text-white">Confirm your age</h2>
        <p className="text-sm text-zinc-400">Pampr is for adults only. Please confirm you are 18 or older to continue.</p>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left text-sm text-zinc-200">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="size-4 accent-rose-500" />I am 18 years or older
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          disabled={!checked || busy}
          onClick={confirm}
          className="w-full rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 py-3 font-semibold text-white transition disabled:opacity-40"
        >
          {busy ? 'Confirming…' : 'Continue'}
        </button>
      </div>
    </Modal>
  );
}
