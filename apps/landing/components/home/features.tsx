import { Lock, Play } from 'lucide-react';
import type { ReactNode } from 'react';
import { FEATURE_CHAT } from '@/lib/content';
import type { MediaKey } from '@/lib/media';
import { MediaFrame } from '../media-frame';
import { Bubble } from '../ui';

// The same words as "relationship" in apps/api/src/scripts/cast.ts.
const WALL: { slot: MediaKey; name: string; who: string }[] = [
  { slot: 'meera', name: 'Meera', who: 'The neighbour across the landing' },
  { slot: 'veer', name: 'Veer', who: 'The stranger who fixed your car' },
  { slot: 'zoya', name: 'Zoya', who: 'The lawyer you can’t win against' },
  { slot: 'tara', name: 'Tara', who: 'Your surf teacher in Goa' },
];

/** The app's home screen: a wall of companions. */
function WallArt() {
  return (
    <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-2.5 p-4" aria-hidden="true">
      {WALL.map((c) => (
        <div key={c.slot} className="relative overflow-clip rounded-[1.3rem]">
          <MediaFrame slot={c.slot} instance="wall" sizes="(min-width: 1024px) 190px, 45vw" label={false} className="size-full" />
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink/95 via-ink/65 to-transparent px-3 pb-2.5 pt-10">
            <p className="font-medium leading-tight text-white">{c.name}</p>
            <p className="text-[0.8125rem] leading-snug text-white/85">{c.who}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ChatArt() {
  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="flex flex-col items-center gap-1 border-b border-rule py-3 text-sm text-fg">
        <MediaFrame slot="aanya" instance="chat" sizes="44px" label={false} className="size-11 rounded-full" />
        Aanya
      </div>
      <div className="flex flex-1 flex-col justify-center gap-2 px-5 sm:px-6">
        {FEATURE_CHAT.map((line) => (
          <Bubble key={line.text} from={line.from} name="Aanya" className="reveal max-w-[84%]">
            {line.text}
          </Bubble>
        ))}
      </div>
    </div>
  );
}

/** Photos arrive blurred and stay that way until the visitor opens them, as in the app. Here it's a checkbox. */
function MediaArt() {
  return (
    <>
      <div className="absolute left-[8%] top-[8%] w-[54%] -rotate-4">
        <MediaFrame slot="featureVideo" sizes="(min-width: 1024px) 220px, 50vw" label={false} className="aspect-[4/5] rounded-3xl" />
        <span className="glass !absolute left-3 top-3 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-fg">
          <Play aria-hidden="true" className="size-3 fill-current" /> Video
        </span>
      </div>
      <label className="group/lock absolute bottom-[8%] right-[8%] w-[54%] rotate-5 cursor-pointer overflow-clip rounded-3xl shadow-2xl has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-fg">
        <input type="checkbox" className="peer sr-only" aria-label="Open the sample photo" />
        <MediaFrame slot="featurePhoto" sizes="(min-width: 1024px) 220px, 50vw" label={false} className="aspect-[4/5] scale-135 blur-lg transition-[filter,scale] duration-1000 ease-cut peer-checked:scale-100 peer-checked:blur-none" />
        <span className="glass !absolute inset-0 m-auto flex h-11 w-fit items-center gap-2 rounded-full px-4 font-medium text-fg transition-[opacity,scale] duration-500 ease-cut peer-checked:scale-75 peer-checked:opacity-0">
          <Lock aria-hidden="true" className="size-4" /> Open
        </span>
      </label>
    </>
  );
}

// Only what the app does today: no voice or video calls.
const FEATURES: { title: string; text: string; tone: string; art: ReactNode }[] = [
  {
    title: 'Each one has a story with you',
    text: 'The neighbour across the landing. The stranger who fixed your car. Pick one, and they’ve already written to you.',
    tone: 'tone-dark',
    art: <WallArt />,
  },
  {
    title: 'She picks up where you left off',
    text: 'Talk in Hinglish, Hindi or English. She remembers what you told her, and brings it up when it matters.',
    tone: 'bg-card',
    art: <ChatArt />,
  },
  {
    title: 'She sends you something',
    text: 'Photos and videos land right in your chat. They arrive blurred, and opening them is up to you.',
    tone: 'tone-dark',
    art: <MediaArt />,
  },
];

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="tone-light section-y">
      <div className="shell">
        <h2 id="features-title" className="title-lg reveal">
          <span className="inline-block">Looks real.</span> <span className="inline-block">Remembers you.</span> <span className="inline-block">Sends proof.</span>
        </h2>
        <ul className="mt-10 grid gap-x-6 gap-y-12 sm:mt-16 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="grid items-center gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-1 lg:content-start">
              <div className={`relative aspect-square overflow-clip rounded-[2rem] ${f.tone}`}>{f.art}</div>
              <div className="lg:px-2">
                <h3 className="title-sm">{f.title}</h3>
                <p className="mt-3 max-w-md leading-relaxed sm:text-lg sm:leading-relaxed">{f.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
