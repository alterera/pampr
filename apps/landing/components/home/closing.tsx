import { appHref } from '@/lib/site';
import { ButtonLink } from '../ui';

export function Closing() {
  return (
    <section aria-labelledby="closing-title" className="relative isolate overflow-x-clip">
      <div aria-hidden="true" className="absolute inset-x-0 -top-24 bottom-0 -z-10 bg-[radial-gradient(50rem_30rem_at_50%_100%,rgb(216_31_79/0.45),transparent_70%)]" />
      <div className="shell flex flex-col items-center py-28 text-center sm:py-36 lg:py-44">
        <h2 id="closing-title" className="reveal font-display text-[clamp(2.75rem,1.5rem+5.5vw,5.5rem)] leading-[1.02] tracking-[-0.02em] text-cream">
          She’s still up. <span className="block italic text-champagne">Are you?</span>
        </h2>
        <p className="reveal mt-7 max-w-md text-lg leading-relaxed">Make an account, say hello, and take all the time you like.</p>
        <ButtonLink href={appHref('/signin')} className="mt-9">
          Say hello
        </ButtonLink>
      </div>
    </section>
  );
}
