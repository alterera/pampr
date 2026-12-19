import type { ReactNode } from 'react';

/** Opening of every inner page. */
export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="shell pb-12 pt-14 sm:pb-16 sm:pt-24">
      <h1 className="cut-in max-w-[14ch] display text-[clamp(3.5rem,1.8rem+7.2vw,8rem)] !leading-[0.88] !tracking-[-0.025em]">{title}</h1>
      {children && <div className="cut-in mt-8 max-w-2xl text-lg leading-relaxed sm:text-xl sm:leading-relaxed">{children}</div>}
    </div>
  );
}
