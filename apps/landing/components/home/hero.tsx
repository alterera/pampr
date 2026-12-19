'use client';

import { useState, type CSSProperties } from 'react';
import { HERO_CHAT } from '@/lib/content';
import { MediaFrame } from '../media-frame';
import { Bubble, ButtonLink } from '../ui';
import { Petals } from './petals';

const order = (i: number) => ({ '--i': i }) as CSSProperties;

/** She types for a moment, then says it. Both sit in one cell, so the bubble never changes size. */
function Says({ children, quick = false }: { children: string; quick?: boolean }) {
  return (
    <span className="grid" style={quick ? ({ '--start': '0.5s', '--wait': '1.8s' } as CSSProperties) : undefined}>
      <span className="said [grid-area:1/1]">{children}</span>
      <span aria-hidden="true" className="typing flex items-center gap-1 opacity-0 [grid-area:1/1]">
        <i className="size-1.5 rounded-full bg-current" />
        <i className="size-1.5 rounded-full bg-current" />
        <i className="size-1.5 rounded-full bg-current" />
      </span>
    </span>
  );
}

/**
 * She speaks first, in a message beside her photo, and the visitor can answer with one of three replies.
 * Wide screens: copy on the left, photo sliced in along a diagonal on the right.
 * Smaller ones: the photo fills the background from the left, the chat floats beside her face, the copy sits below.
 */
export function Hero({ startHref }: { startHref: string }) {
  const [said, setSaid] = useState<number | null>(null);
  const reply = said === null ? null : HERO_CHAT.replies[said];

  return (
    <section className="tone-dark relative isolate flex min-h-[clamp(37rem,100svh,60rem)] flex-col justify-end overflow-clip [--photo:clamp(30rem,82svh,50rem)] lg:min-h-[clamp(40rem,100dvh,64rem)] lg:justify-center">
      {/* Below lg the box has the photo's own shape, placed so her face is a third of the way across. */}
      <div id="hero-photo" className="absolute left-[calc(33vw-var(--photo)*0.622)] top-16 aspect-[1182/1330] h-(--photo) max-lg:[mask-image:linear-gradient(to_right,#000_80%,transparent)] lg:inset-y-0 lg:left-auto lg:right-0 lg:aspect-auto lg:h-auto lg:w-1/2">
        <MediaFrame
          slot="heroMain"
          sizes="(min-width: 1024px) 50vw, 42rem"
          priority
          className="lean size-full max-lg:!bg-transparent lg:blade-in lg:[clip-path:polygon(34%_0,100%_0,100%_100%,0_100%)] lg:[&_img]:!top-[4.75rem] lg:[&_img]:!h-[calc(100%-4.75rem)]"
        />
      </div>
      <Petals from="#hero-photo" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[34rem] bg-linear-to-t from-ink from-45% via-ink/75 via-65% to-transparent lg:hidden" />

      {/* The chat. New messages push the older ones up, as on a phone. */}
      <div aria-live="polite" className="absolute right-4 top-24 z-10 flex w-[46vw] max-w-72 flex-col gap-2 sm:right-8 sm:top-32 lg:bottom-16 lg:left-[58%] lg:right-auto lg:top-auto lg:w-80 lg:max-w-none">
        <Bubble from="her" name="She" className="pop shadow-lg">
          <Says>{HERO_CHAT.opening}</Says>
        </Bubble>
        {reply && (
          <>
            <Bubble key={reply.you} from="you" name="You" className="pop origin-bottom-right shadow-lg">
              {reply.you}
            </Bubble>
            <Bubble key={reply.her} from="her" name="She" className="focus-in shadow-lg">
              <Says quick>{reply.her}</Says>
            </Bubble>
          </>
        )}
      </div>

      <div className="shell relative z-10 pb-8 sm:pb-14 lg:pb-14 lg:pt-28">
        <h1 className="display-light text-[clamp(2.6rem,min(1rem+5.9vw,12.5svh),6.75rem)] !leading-[1.06]">
          <span className="focus-in block">Come here.</span>
          <span className="focus-in block" style={order(2)}>
            Let me spoil you.
          </span>
        </h1>
        <p className="focus-in mt-4 max-w-[29rem] text-base leading-relaxed sm:mt-6 sm:text-lg xl:text-xl xl:leading-[1.7]" style={order(4)}>
          Wanna feel the magic of being with someone who gets you, teases you, and makes you feel the fire?
        </p>
        <div className="focus-in mt-6 flex flex-wrap gap-2.5 sm:mt-9" style={order(5)}>
          <ButtonLink href={startHref}>Meet your companion</ButtonLink>
          <ButtonLink href="#mood" variant="glass">
            Choose a mood
          </ButtonLink>
        </div>
        <div role="group" aria-label="Answer her" className="focus-in mt-6 max-w-[32rem] border-t border-rule pt-4 sm:mt-9 sm:pt-6" style={order(7)}>
          <p aria-hidden="true" className="text-sm">
            Answer her
          </p>
          {/* One row that scrolls sideways on a narrow phone; the padding keeps focus rings and shadows whole. */}
          <div className="no-scrollbar -mx-5 -my-1 flex gap-2 overflow-x-auto px-5 py-3 sm:-mx-8 sm:px-8 lg:-mx-2 lg:px-2">
            {HERO_CHAT.replies.map((r, i) => (
              <button key={r.you} type="button" aria-pressed={i === said} onClick={() => setSaid(i)} className={`btn shrink-0 ${i === said ? 'bg-[#006ee0] text-white hover:!filter-none' : 'glass text-fg'}`}>
                {r.you}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
