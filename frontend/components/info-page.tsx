import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteFooter } from './discover/site-footer';

/** Simple public page for footer links (About / Terms / Privacy / Contact). No sign-in needed. */
export function InfoPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-white/5">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-4">
          <Link href="/" className="bg-gradient-to-r from-rose-400 to-fuchsia-400 bg-clip-text text-xl font-extrabold tracking-tight text-transparent">
            pampr
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <Link href="/" className="mb-6 flex w-fit items-center gap-1 text-sm text-zinc-400 hover:text-white">
          <ArrowLeft className="size-4" /> Back
        </Link>
        <h1 className="text-3xl font-bold text-white">{title}</h1>
        <div className="mt-6 flex flex-col gap-4 text-sm leading-relaxed text-zinc-300">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function DraftNotice() {
  return <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-amber-200">This page is being drafted and will be published before launch.</p>;
}
