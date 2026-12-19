import { appHref } from '@/lib/site';
import { ButtonLink } from '../ui';
import { Flower, type FlowerKind } from './flower';

const GARDEN: FlowerKind[] = ['aster', 'rose', 'lily', 'peony'];

/** The bouquet again, all of it open this time: the flowers bloom as the visitor scrolls to the end. Their stems grow on behind the frosted footer. */
export function Closing() {
  return (
    <section aria-labelledby="closing-title" className="tone-dark -mb-60 overflow-clip pb-60 sm:-mb-80 sm:pb-80">
      <div className="shell flex flex-col items-center pt-20 text-center sm:pt-32">
        <h2 id="closing-title" className="display-light text-[clamp(2.75rem,1.5rem+5vw,6.25rem)] !leading-[1.06]">
          She’s still up. <span className="block">Are you?</span>
        </h2>
        <p className="mt-5 max-w-sm text-balance leading-relaxed sm:text-lg sm:leading-relaxed">Make an account, say hello, and take all the time you like.</p>
        <ButtonLink href={appHref('/signin')} className="mt-8">
          Say hello
        </ButtonLink>
        <div className="bloom-on-view mt-10 flex h-48 w-full max-w-4xl justify-around sm:mt-14 sm:h-80">
          {GARDEN.map((kind) => (
            <div key={kind} className="flex h-72 w-0 justify-center sm:h-[34rem]">
              <Flower kind={kind} id={`closing-${kind}`} open stem={860} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
