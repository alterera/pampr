'use client';

import { X } from 'lucide-react';
import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * A dialog: a sheet from the bottom on phones, a card in the middle on larger screens. Render it only while it's open.
 * `hidden` takes it off the screen but keeps
 * what's typed in it. It's the browser's own <dialog>, so focus stays inside, Escape closes it and focus goes back afterwards.
 */
export function Modal({ title, onClose, children, wide, bare, hidden }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; bare?: boolean; hidden?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);

  // Next keeps hidden pages in the document, so the dialog must close with the page or it would block the next one.
  useLayoutEffect(() => {
    const d = ref.current!;
    if (hidden) return;
    d.showModal();
    // Opening it puts focus on the close button, also when a box inside asked for it.
    d.querySelector<HTMLElement>('[data-focus]')?.focus();
    return () => d.close();
  }, [hidden]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={
        bare
          ? 'tone-dark m-0 h-dvh max-h-none w-screen max-w-none bg-ink'
          : `tone-dark sheet-in mx-auto mb-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[2rem] bg-ink-2 sm:my-auto sm:rounded-[2rem] ${wide ? 'sm:max-w-3xl' : 'sm:max-w-md'}`
      }
    >
      {bare ? (
        children
      ) : (
        <div className="relative p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-7">
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn absolute right-3 top-3 z-10 sm:right-4 sm:top-4">
            <X className="size-5" />
          </button>
          {children}
        </div>
      )}
    </dialog>
  );
}
