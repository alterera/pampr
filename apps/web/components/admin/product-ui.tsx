'use client';

import type { AdminCompanion, AdminFile, OrderKind } from '@pampr/contracts';
import { ArrowDown, ArrowUp, Upload } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Modal } from '@/components/modal';
import { useApp } from '@/components/providers';
import { Button, Notice } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { uploadFile } from '@/lib/upload';
import { errMsg, Field, ghost, input } from './ui';

/** What the pages for banners, series, packs, clips and rooms share. */

const ACCEPT = { image: 'image/jpeg,image/png,image/webp', video: 'video/mp4,video/webm,video/quicktime', both: 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime' };

/** A button that uploads what they pick, one after the other, and says how far it is. */
export function UploadButton({ kind, multiple, onFile, children }: { kind: keyof typeof ACCEPT; multiple?: boolean; onFile: (f: AdminFile) => void | Promise<void>; children: ReactNode }) {
  const { call } = useApp();
  const picker = useRef<HTMLInputElement>(null);
  const [now, setNow] = useState<{ name: string; share: number; left: number } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);

  async function upload(files: File[]) {
    setFailed([]);
    for (const [i, file] of files.entries()) {
      const show = (share: number) => setNow({ name: file.name, share, left: files.length - i - 1 });
      show(0);
      try {
        await onFile(await uploadFile(call, file, show));
      } catch (e) {
        setFailed((all) => [...all, `${file.name}: ${errMsg(e)}`]);
      }
    }
    setNow(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={picker}
        type="file"
        hidden
        multiple={multiple}
        accept={ACCEPT[kind]}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void upload(files);
        }}
      />
      <button type="button" className={`${ghost} w-fit`} disabled={!!now} onClick={() => picker.current?.click()}>
        <Upload className="size-4" aria-hidden /> {children}
      </button>
      {now && (
        <div className="flex max-w-sm flex-col gap-1.5">
          <p className="truncate text-sm" role="status">
            {now.name}
            {now.left > 0 && `, ${now.left} more after this`}
          </p>
          <progress className="h-1.5 w-full accent-red" value={now.share || undefined} max={1} aria-label={`Uploading ${now.name}`} />
        </div>
      )}
      {failed.map((f) => (
        <Notice key={f}>{f}</Notice>
      ))}
    </div>
  );
}

export function Thumb({ file, className = 'h-20 w-14' }: { file: AdminFile | null; className?: string }) {
  const src = file && (file.posterUrl ?? (file.type === 'IMAGE' ? file.url : null));
  return src ? <img src={src} alt="" loading="lazy" className={`shrink-0 rounded-xl bg-ink-2 object-cover ${className}`} /> : <span className={`shrink-0 rounded-xl bg-white/10 ${className}`} />;
}

/** One picture or video inside a form. */
export function FileField({ label, hint, kind, file, onChange }: { label: string; hint?: string; kind: keyof typeof ACCEPT; file: AdminFile | null; onChange: (f: AdminFile) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[0.9375rem] font-medium text-fg">{label}</span>
      <div className="flex items-center gap-4">
        {file && (
          <a href={file.url} target="_blank" rel="noreferrer" aria-label={`Open the ${file.type === 'VIDEO' ? 'video' : 'picture'}`}>
            <Thumb file={file} />
          </a>
        )}
        <UploadButton kind={kind} onFile={onChange}>
          {file ? 'Use another file' : kind === 'video' ? 'Upload a video' : 'Upload a picture'}
        </UploadButton>
      </div>
      {hint && <span className="text-sm">{hint}</span>}
    </div>
  );
}

export function CompanionSelect({ companions, value, onChange, disabled }: { companions: AdminCompanion[]; value: string; onChange: (id: string) => void; disabled?: boolean }) {
  return (
    <Field label="Character">
      <select className={input} required value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>
          Pick one
        </option>
        {companions.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.isActive ? '' : ' (hidden)'}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** A list from the API, with the two things every row can do: change one thing, and move. */
export function useRows<T extends { id: string }>(path: string, kind?: OrderKind) {
  const { call, handleError } = useApp();
  const { data: rows, error, setData, reload } = useLoad<T[]>(path);

  async function change(what: string, method: 'PATCH' | 'DELETE' | 'POST', body?: unknown) {
    try {
      await call(what, { method, body });
      return true;
    } catch (e) {
      handleError(e);
      return false;
    } finally {
      reload();
    }
  }
  function move(i: number, by: 1 | -1) {
    const next = moved(rows!, i, by);
    setData(next);
    void change('/admin/order', 'POST', { kind, ids: next.map((r) => r.id) });
  }
  return { rows, error, reload, change, move };
}

export function moved<T>(list: T[], i: number, by: 1 | -1) {
  const next = [...list];
  [next[i], next[i + by]] = [next[i + by], next[i]];
  return next;
}

/** Arrows, so putting things in order also works with a keyboard and on a phone. */
export function Movers({ i, n, name, onMove }: { i: number; n: number; name: string; onMove: (by: 1 | -1) => void }) {
  return (
    <span className="flex">
      <button type="button" className="icon-btn text-muted" disabled={i === 0} onClick={() => onMove(-1)} aria-label={`Move ${name} up`} title="Move up">
        <ArrowUp className="size-4" />
      </button>
      <button type="button" className="icon-btn text-muted" disabled={i === n - 1} onClick={() => onMove(1)} aria-label={`Move ${name} down`} title="Move down">
        <ArrowDown className="size-4" />
      </button>
    </span>
  );
}

/** One line of a list: picture, words, then what you can do with it. */
export function ItemRow({ picture, title, sub, badge, children }: { picture: ReactNode; title: string; sub?: ReactNode; badge?: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule py-3 first:border-0">
      <div className="flex min-w-56 flex-1 items-center gap-4">
        {picture}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-fg">
            <span className="break-words">{title}</span> {badge}
          </p>
          {sub && <p className="text-sm">{sub}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </li>
  );
}

/** A form in a dialog. Closes when it's saved. */
export function FormDialog({
  title,
  onClose,
  onSave,
  ready = true,
  save = 'Save',
  children,
}: {
  title: string;
  onClose: () => void;
  onSave: () => Promise<unknown>;
  ready?: boolean;
  save?: string;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave();
      onClose();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <h2 className="title-sm pr-12">{title}</h2>
        {children}
        {error && <Notice>{error}</Notice>}
        <Button type="submit" busy={busy} disabled={!ready}>
          {save}
        </Button>
      </form>
    </Modal>
  );
}
