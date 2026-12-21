import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

const VARIANT = { red: 'glass-red text-white', glass: 'glass text-fg', white: 'bg-white text-ink', plain: 'border border-rule text-fg' };
type Variant = keyof typeof VARIANT;

export const btn = (variant: Variant = 'red', className = '') => `btn ${VARIANT[variant]} ${className}`;

export function Button({ variant, busy, className, children, disabled, ...rest }: ComponentProps<'button'> & { variant?: Variant; busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={btn(variant, className)}>
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, className, ...rest }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...rest} className={btn(variant, className as string)} />;
}

export function Avatar({ src, name, className = 'size-10' }: { src: string | null; name: string; className?: string }) {
  return src ? (
    <img src={src} alt="" loading="lazy" className={`shrink-0 rounded-full bg-ink-2 object-cover object-top ${className}`} />
  ) : (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-card font-medium text-fg ${className}`}>
      {name[0]}
    </span>
  );
}

/** Says plainly that this is an AI character. Shown next to names and on media. */
export function AiTag() {
  return (
    <span title="AI character" className="rounded-md border border-rule px-1.5 py-px text-[0.6875rem] font-medium leading-4 text-muted">
      AI
    </span>
  );
}

export function Spinner({ className = 'size-6' }: { className?: string }) {
  return <Loader2 className={`animate-spin text-fg ${className}`} role="status" aria-label="Loading" />;
}

export function FullPageSpinner() {
  return (
    <div className="flex min-h-[70dvh] flex-1 items-center justify-center">
      <Spinner className="size-7" />
    </div>
  );
}

export function Notice({ tone = 'bad', children }: { tone?: 'bad' | 'ok' | 'warn'; children: ReactNode }) {
  const colour = { bad: 'text-bad', ok: 'text-ok', warn: 'text-warn' }[tone];
  return (
    <p role={tone === 'bad' ? 'alert' : 'status'} className={`rounded-2xl bg-card px-4 py-3 text-[0.9375rem] ${colour}`}>
      {children}
    </p>
  );
}

/** Nothing here yet: says why, and what to do next. `page` when it's all there is on the page. */
export function Empty({ title, children, action, page }: { page?: boolean; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      {page ? <h1 className="title-lg">{title}</h1> : <h2 className="title-sm">{title}</h2>}
      {children && <p className="max-w-sm">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** A sideways row that a finger, wheel or keyboard can move. Snaps to its items. */
export const ROW = 'no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:-mx-8 sm:scroll-px-8 sm:gap-4 sm:px-8';

/** The heading of a part of a page, with a way to see the rest. */
export function SectionTitle({ id, children, href }: { id?: string; children: ReactNode; href?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 id={id} className="display-light text-[1.6rem] sm:text-[1.9rem]">
        {children}
      </h2>
      {href && (
        <Link href={href} className="-my-2 shrink-0 py-2 text-[0.9375rem] font-medium text-fg underline-offset-4 hover:underline">
          See all
        </Link>
      )}
    </div>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="flex flex-col gap-2">
      <h1 className="display-light text-[2rem] sm:text-[2.5rem]">{children}</h1>
      {sub && <p className="max-w-prose">{sub}</p>}
    </header>
  );
}

/** One choice out of a few, side by side. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar flex w-fit max-w-full overflow-x-auto rounded-full bg-card p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 shrink-0 cursor-pointer rounded-full px-4 text-[0.9375rem] font-medium transition-colors ${value === o.value ? 'bg-white text-ink' : 'text-muted hover:text-fg'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className="-m-2 shrink-0 cursor-pointer p-2">
      <span className={`block h-7 w-12 rounded-full p-0.5 transition-colors ${checked ? 'bg-red' : 'bg-white/25'}`}>
        <span className={`block size-6 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}
