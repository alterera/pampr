'use client';

import { Loader2, Save, X } from 'lucide-react';
import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { btn, Button } from '@/components/ui';

/** Shared admin form styling. */
export const input = 'field';
export const primary = btn('red');
export const ghost = btn('plain');

/** One block of a page. `hint` says what it's for when the title can't. */
export function Card({ title, hint, children, action }: { title: string; hint?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-[1.75rem] bg-card p-5 sm:p-7">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="title-sm">{title}</h2>
          {hint && <p className="max-w-prose text-[0.9375rem]">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One number worth a glance, inside a <dl>. */
export function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 border-t border-rule pt-4">
      <dt className="text-[0.9375rem]">{label}</dt>
      <dd className="display-light text-[2rem] tabular-nums">{value}</dd>
      <dd className="text-sm">{note}</dd>
    </div>
  );
}

/** Rows to compare. The first column is the name, the rest line up on the right. Scrolls sideways when it has to. */
export function DataTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div tabIndex={0} role="group" aria-label={`Table: ${head.join(', ')}`} className="overflow-x-auto">
      <table className="w-full text-left text-[0.9375rem]">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={`whitespace-nowrap pb-2 font-normal ${i ? 'pl-5 text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={n} className="border-t border-rule">
              {r.map((cell, i) =>
                i ? (
                  <td key={i} className="whitespace-nowrap py-3 pl-5 text-right tabular-nums text-fg">
                    {cell}
                  </td>
                ) : (
                  <th key={i} scope="row" className="min-w-36 break-words py-3 font-medium text-fg">
                    {cell}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[0.9375rem] font-medium text-fg">{label}</span>
      {children}
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </label>
  );
}

const TONE = { ok: 'bg-ok/15 text-ok', warn: 'bg-warn/15 text-warn', bad: 'bg-bad/15 text-bad', plain: 'bg-white/10 text-fg' };

/** A short state, like "Live" or "Hidden". */
export function Badge({ tone = 'plain', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return <span className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8125rem] font-medium ${TONE[tone]}`}>{children}</span>;
}

/** A list of short words: type one and press Enter. */
export function ChipInput({
  label,
  hint,
  value,
  onChange,
  max = 12,
  placeholder = 'Type and press Enter',
}: {
  label: string;
  hint?: string;
  value: string[];
  onChange: (v: string[]) => void;
  max?: number;
  placeholder?: string;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const full = value.length >= max;

  function add(raw: string) {
    const next = raw
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x && !value.includes(x));
    if (next.length) onChange([...value, ...new Set(next)].slice(0, max));
    setText('');
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.9375rem] font-medium text-fg">
        {label}
      </label>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-2xl border border-rule bg-card p-1.5 focus-within:border-fg">
        {value.map((v) => (
          <span key={v} className="flex min-h-8 items-center gap-1 rounded-full bg-white/10 pl-3 pr-1 text-[0.9375rem] text-fg">
            {v}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`Remove ${v}`} className="grid size-7 cursor-pointer place-items-center rounded-full hover:bg-white/10">
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          disabled={full}
          maxLength={40}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => add(text)}
          placeholder={full ? `${max} is the most` : placeholder}
          className="min-h-8 min-w-36 flex-1 bg-transparent px-2 text-base text-fg outline-none"
        />
      </div>
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </div>
  );
}

/** A button that asks once more in the same place, so nothing is deleted by a slip. */
export function ConfirmButton({
  children,
  ask,
  confirm,
  onConfirm,
  disabled,
  label,
}: {
  children: ReactNode;
  ask?: string;
  confirm: string;
  onConfirm: () => void;
  disabled?: boolean;
  label: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button type="button" className={typeof children === 'string' ? ghost : 'icon-btn text-muted'} disabled={disabled} onClick={() => setAsking(true)} aria-label={label} title={label}>
        {children}
      </button>
    );
  return (
    <span role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      {ask && <span className="text-sm text-fg">{ask}</span>}
      <button type="button" autoFocus className="btn bg-bad text-ink" disabled={disabled} onClick={onConfirm}>
        {confirm}
      </button>
      <button type="button" className={ghost} onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  );
}

/** Set while a form has changes that aren't saved. The admin navigation asks before leaving. */
export const unsaved = { current: false };

function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    unsaved.current = true;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      unsaved.current = false;
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty]);
}

/** Shows up as soon as something changed, and stays in reach on long forms. Put it last inside the form. */
export function SaveBar({ dirty, busy, error, onReset, label = 'Save changes' }: { dirty: boolean; busy: boolean; error: string | null; onReset?: () => void; label?: string }) {
  useUnsaved(dirty);
  if (!dirty && !error) return null;
  return (
    <div className="sticky bottom-4 z-30">
      <div className="glass-thick sheet-in flex flex-wrap items-center gap-2 rounded-[1.75rem] p-2 pl-5">
        <p role="status" className={`min-w-40 flex-1 text-[0.9375rem] ${error ? 'text-bad' : 'text-fg'}`}>
          {error ?? 'You have unsaved changes.'}
        </p>
        {onReset && (
          <Button variant="plain" onClick={onReset} disabled={busy}>
            Undo
          </Button>
        )}
        <button className={primary} disabled={busy || !dirty}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />} {label}
        </button>
      </div>
    </div>
  );
}

export { errorText as errMsg } from '@/components/providers';

/** Between the API's UTC times and a datetime-local box, which is in the browser's own time. */
export const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
