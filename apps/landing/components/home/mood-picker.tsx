'use client';

import { useState, type CSSProperties } from 'react';
import { MOODS } from '@/lib/content';
import { ButtonLink } from '../ui';

/** The visitor picks how they want to be treated; the sample chat and the room's glow follow. */
export function MoodPicker({ startHref }: { startHref: string }) {
  const [id, setId] = useState(MOODS[0].id);
  const mood = MOODS.find((m) => m.id === id) ?? MOODS[0];

  return (
    <section id="mood" aria-labelledby="mood-title" className="relative isolate overflow-clip transition-[--glow] duration-1000" style={{ '--glow': mood.glow } as CSSProperties}>
      <div aria-hidden="true" className="absolute inset-0 -z-10 mask-[linear-gradient(transparent,black_25%,black_75%,transparent)] bg-[radial-gradient(60rem_38rem_at_72%_50%,var(--glow),transparent_70%)] opacity-60" />
      <div className="shell section-y grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 id="mood-title" className="title-lg reveal">
            How do you want to be pampered tonight?
          </h2>
          <div role="group" aria-labelledby="mood-title" className="mt-9 flex flex-col">
            {MOODS.map((m) => {
              const on = m.id === id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setId(m.id)}
                  className={`group flex min-h-16 flex-col items-start justify-center border-b py-4 text-left transition-colors duration-300 ${on ? 'border-champagne' : 'border-blush/20 hover:border-blush/50'}`}
                >
                  <span className={`font-display text-2xl transition-[color,translate] duration-300 sm:text-3xl ${on ? 'translate-x-3 italic text-champagne' : 'text-cream group-hover:translate-x-1'}`}>{m.label}</span>
                  <span className={`mt-1 transition-[color,translate] duration-300 ${on ? 'translate-x-3 text-cream' : 'text-blush/80'}`}>{m.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mx-auto w-full max-w-md">
          <div className="flex min-h-[30rem] flex-col rounded-[2rem] border border-blush/15 bg-wine-950/70 p-5 shadow-2xl shadow-wine-950/50 backdrop-blur-sm sm:p-7">
            <div className="flex items-baseline justify-between gap-4 border-b border-blush/10 pb-4">
              <p className="font-display text-2xl text-cream">{mood.companion}</p>
              <p className="text-sm text-dusk">Sample chat</p>
            </div>
            <ul key={mood.id} aria-live="polite" className="flex flex-1 flex-col justify-end gap-2.5 py-6">
              {mood.chat.map((line, i) => (
                <li
                  key={i}
                  style={{ '--i': i } as CSSProperties}
                  className={`bubble max-w-[82%] rounded-3xl px-4 py-2.5 leading-snug ${line.from === 'you' ? 'self-end rounded-br-md bg-rose-hot text-white' : 'self-start rounded-bl-md bg-wine-700 text-cream'}`}
                >
                  <span className="sr-only">{line.from === 'you' ? 'You: ' : `${mood.companion}: `}</span>
                  {line.text}
                </li>
              ))}
            </ul>
            <ButtonLink href={startHref} className="w-full">
              Your turn to reply
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
