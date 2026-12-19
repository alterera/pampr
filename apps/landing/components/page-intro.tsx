import type { ReactNode } from 'react';

/** Opening of every inner page. */
export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="shell pb-12 pt-14 sm:pb-16 sm:pt-24">
      <h1 className="rise max-w-4xl font-display text-[clamp(2.75rem,1.6rem+5vw,5rem)] leading-[1.02] tracking-[-0.02em] text-cream">{title}</h1>
      {children && <div className="rise mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl sm:leading-relaxed">{children}</div>}
    </div>
  );
}
