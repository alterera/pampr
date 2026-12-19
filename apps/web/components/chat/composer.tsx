'use client';

import { ArrowUp, Camera } from 'lucide-react';
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';

const MAX = 1000;

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSend: (text: string) => void;
  onAskPhoto: () => void;
  disabled: boolean;
  name: string;
  /** Start typing right away (after tapping Reply on a post). */
  focus: boolean;
}

/** Grows with the text. Enter sends and Shift+Enter starts a new line; on phones Enter is always a new line. */
export function Composer({ value, onChange, onSend, onAskPhoto, disabled, name, focus }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);

  useEffect(() => {
    const el = ref.current!;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 144)}px`;
  }, [value]);

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (value.trim() && !disabled) onSend(value);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(hover: hover)').matches) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={submit} className="flex items-end gap-1.5">
      <button type="button" onClick={onAskPhoto} disabled={disabled} aria-label="Ask for a photo" title="Ask for a photo" className="icon-btn">
        <Camera className="size-6" strokeWidth={1.8} />
      </button>
      <div className="relative flex-1">
        <textarea
          ref={ref}
          rows={1}
          maxLength={MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={`Message ${name}`}
          aria-label={`Message ${name}`}
          className="no-scrollbar block max-h-36 min-h-11 w-full resize-none rounded-[1.4rem] border border-rule bg-transparent py-2 pl-4 pr-12 text-base leading-[1.6] text-fg outline-none focus:border-white/50"
        />
        <button type="submit" disabled={!value.trim() || disabled} aria-label="Send" className="absolute bottom-0 right-0 grid size-11 cursor-pointer place-items-center">
          <span className="grid size-8 place-items-center rounded-full bg-you text-white">
            <ArrowUp className="size-5" strokeWidth={2.5} aria-hidden />
          </span>
        </button>
      </div>
    </form>
  );
}
