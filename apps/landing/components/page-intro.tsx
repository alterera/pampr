import type { ReactNode } from 'react';

/** Opening of every inner page. */
export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="shell pb-12 pt-32 sm:pb-16 sm:pt-44">
      <h1 className="cut-in max-w-[14ch] display-light text-[clamp(2.75rem,1.5rem+4.6vw,5.75rem)]">{title}</h1>
      {children && <div className="cut-in mt-8 max-w-2xl text-lg leading-relaxed sm:text-xl sm:leading-relaxed">{children}</div>}
    </div>
  );
}
