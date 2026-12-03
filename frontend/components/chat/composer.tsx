'use client';

import { Camera, Send } from 'lucide-react';
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';

const MAX = 1000;

/** Auto-growing message box. Enter sends, Shift+Enter adds a line. The camera asks for a photo. */
export function Composer({
  value,
  onChange,
  onSend,
  onAskPhoto,
  disabled,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: (text: string) => void;
  onAskPhoto: () => void;
  disabled: boolean;
  placeholder: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [value]);

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!value.trim() || disabled) return;
    onSend(value);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={submit} className="flex items-end gap-2 border-t border-white/5 bg-zinc-900/95 p-3">
      <button
        type="button"
        onClick={onAskPhoto}
        disabled={disabled}
        className="mb-0.5 rounded-full p-2.5 text-zinc-400 transition hover:bg-white/10 hover:text-rose-300 disabled:opacity-40"
        aria-label="Ask for a photo"
        title="Ask for a photo"
      >
        <Camera className="size-5" />
      </button>
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, MAX))}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        className="max-h-36 min-h-[44px] flex-1 resize-none rounded-3xl border border-white/10 bg-white/5 px-4 py-2.5 text-[15px] leading-snug outline-none placeholder:text-zinc-500 focus:border-rose-500/70"
      />
      <button
        disabled={!value.trim() || disabled}
        className="mb-0.5 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 p-3 text-white shadow-md shadow-rose-500/20 transition hover:brightness-110 disabled:opacity-40 disabled:shadow-none"
        aria-label="Send"
      >
        <Send className="size-4" />
      </button>
    </form>
  );
}
