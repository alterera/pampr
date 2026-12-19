import type { CSSProperties } from 'react';
import { appHref } from '@/lib/site';
import { MediaFrame } from '../media-frame';
import { Tilt } from '../tilt';
import { ButtonLink } from '../ui';

const order = (i: number) => ({ '--i': i }) as CSSProperties;

export function Hero() {
  return (
    <section className="relative isolate overflow-x-clip">
      <div aria-hidden="true" className="drift absolute -right-40 -top-40 -z-10 size-[44rem] rounded-full bg-[radial-gradient(circle,rgb(226_88_98/0.38),transparent_65%)]" />
      <div aria-hidden="true" className="drift absolute -bottom-60 -left-60 -z-10 size-[40rem] rounded-full bg-[radial-gradient(circle,rgb(196_120_60/0.22),transparent_65%)] [animation-delay:-8s]" />

      <div className="shell grid items-center gap-14 pb-20 pt-12 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:pb-28 lg:pt-20">
        <div className="flex flex-col items-start">
          <h1 className="font-display text-[clamp(3rem,1.6rem+6.2vw,6.25rem)] leading-[0.98] tracking-[-0.025em] text-cream">
            <span className="rise block">Come here.</span>
            <span className="rise block italic text-champagne" style={order(1)}>
              Let us spoil you.
            </span>
          </h1>
          <p className="rise mt-7 max-w-md text-lg leading-relaxed sm:text-xl sm:leading-relaxed" style={order(2)}>
            AI companions who ask about your day, remember the answer, and know exactly when to stop being polite.
          </p>
          <div className="rise mt-9 flex w-full flex-col gap-3 sm:w-auto sm:flex-row" style={order(3)}>
            <ButtonLink href={appHref('/signin')}>Meet your companion</ButtonLink>
            <ButtonLink href="#mood" variant="line">
              Choose a mood
            </ButtonLink>
          </div>
          <p className="rise mt-6 text-sm text-dusk" style={order(4)}>
            Adults 18+ only. Every companion is a fictional AI character.
          </p>
        </div>

        <div className="rise relative mx-auto w-full max-w-[21rem] pb-10 sm:max-w-md lg:mr-0" style={order(2)}>
          <Tilt>
            <MediaFrame slot="heroMain" sizes="(min-width: 640px) 360px, 75vw" priority className="arch ml-auto aspect-[4/5.4] w-[80%]" />
          </Tilt>
          <div className="float-slow absolute bottom-0 left-0 w-[42%]">
            <MediaFrame slot="heroSide" sizes="190px" label={false} className="arch aspect-[4/5] border-4 border-wine-800" />
          </div>
          <p className="bubble absolute bottom-24 right-0 max-w-[12.5rem] rounded-3xl rounded-br-md bg-cream px-5 py-3 leading-snug text-wine-900 shadow-2xl shadow-wine-950/60 sm:-right-4" style={order(2)}>
            There you are. I was getting impatient.
          </p>
        </div>
      </div>
    </section>
  );
}
