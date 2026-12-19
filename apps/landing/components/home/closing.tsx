import { appHref } from '@/lib/site';
import { ButtonLink } from '../ui';

export function Closing() {
  return (
    <section aria-labelledby="closing-title" className="tone-red">
      <div className="shell flex flex-col items-start justify-between gap-10 py-20 sm:py-28 lg:flex-row lg:items-end lg:py-32">
        <h2 id="closing-title" className="display reveal text-[clamp(4rem,1.4rem+11vw,10.5rem)] !leading-[0.86] !tracking-[-0.03em]">
          She’s still up. <span className="block">Are you?</span>
        </h2>
        <div className="max-w-xs shrink-0">
          <p className="text-lg leading-relaxed">Make an account, say hello, and take all the time you like.</p>
          <ButtonLink href={appHref('/signin')} variant="white" className="mt-7 w-full sm:w-auto">
            Say hello
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
