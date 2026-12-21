'use client';

import type { ReportReason } from '@pampr/contracts';
import { useState, type FormEvent } from 'react';
import { Modal } from './modal';
import { errorText, useApp } from './providers';
import { Button, Notice } from './ui';

export interface ReportTarget {
  companionId: string;
  mediaId?: string;
  messageId?: string;
  /** From private content, a series, a clip or a live room. */
  fileId?: string;
  liveMessageId?: string;
  /** What is being reported, e.g. "this photo". */
  what: string;
}

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'UNDERAGE', label: 'Someone looks or sounds under 18' },
  { value: 'REAL_PERSON', label: 'It looks like a real person' },
  { value: 'ILLEGAL', label: 'It’s illegal' },
  { value: 'HARMFUL', label: 'It’s hateful, violent or harmful' },
  { value: 'OTHER', label: 'Something else' },
];

export function ReportDialog({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const { call, toast } = useApp();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason) return setError('Pick a reason first.');
    setBusy(true);
    setError(null);
    try {
      await call('/reports', { body: { ...target, what: undefined, reason, details } });
      toast('Thank you. Our team will look at it.');
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={`Report ${target.what}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <h2 className="title-sm pr-12">What’s wrong with {target.what}?</h2>
        <fieldset className="flex flex-col">
          <legend className="sr-only">Reason</legend>
          {REASONS.map((r) => (
            <label key={r.value} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-rule text-fg last:border-0">
              <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="size-5 accent-red" />
              {r.label}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-2 text-fg">
          Anything we should know? <span className="sr-only">(optional)</span>
          <textarea rows={2} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Optional" className="field" />
        </label>
        {error && <Notice>{error}</Notice>}
        <Button type="submit" busy={busy}>
          Send report
        </Button>
      </form>
    </Modal>
  );
}
