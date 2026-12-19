import { Lock, Play } from 'lucide-react';
import type { ReactNode } from 'react';
import { FEATURE_CHAT } from '@/lib/content';
import { MediaFrame } from '../media-frame';

/** One character in three photos: the point is that it's recognisably the same person. */
function CharacterArt() {
  return (
    <div className="absolute inset-0 grid grid-cols-[1.7fr_1fr] grid-rows-2 gap-1.5 p-5 pb-0 sm:p-6 sm:pb-0">
      <MediaFrame slot="featureFace" sizes="(min-width: 1024px) 230px, 55vw" label={false} className="row-span-2" />
      <MediaFrame slot="featureFaceDay" sizes="140px" label={false} className="transition-[translate] duration-500 ease-cut group-hover:-translate-y-1.5" />
      <MediaFrame slot="featureFaceNight" sizes="140px" label={false} />
      <p className="absolute bottom-0 left-0 flex items-baseline gap-3 bg-red px-5 py-3 text-white">
        <span className="title-sm !text-white">Aanya</span> 24, Mumbai
      </p>
    </div>
  );
}

function ChatArt() {
  return (
    <div className="absolute inset-x-[11%] bottom-0 top-8 flex flex-col border-x-[6px] border-t-[6px] border-ink bg-white transition-[translate] duration-500 ease-cut group-hover:-translate-y-2">
      <div className="flex items-center gap-3 border-b border-rule bg-ink p-3">
        <MediaFrame slot="aanya" instance="chat" sizes="44px" label={false} className="size-11 shrink-0" />
        <p className="font-bold text-white">Aanya</p>
      </div>
      <ul className="flex flex-1 flex-col justify-center gap-2 p-3 text-[0.95rem] leading-snug">
        {FEATURE_CHAT.map((line) => (
          <li key={line.text} className={`reveal max-w-[86%] px-3.5 py-2.5 ${line.from === 'you' ? 'self-end bg-red text-white' : 'self-start bg-bone text-ink'}`}>
            <span className="sr-only">{line.from === 'you' ? 'You: ' : 'Aanya: '}</span>
            {line.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Photos arrive blurred and stay that way until the visitor unlocks them, exactly as in the app. */
function MediaArt() {
  return (
    <>
      <div className="absolute left-[8%] top-[8%] w-[56%] -rotate-4 border-[6px] border-white transition-[rotate,translate] duration-500 ease-cut group-hover:-translate-x-2 group-hover:-rotate-8">
        <MediaFrame slot="featureVideo" sizes="(min-width: 1024px) 220px, 50vw" label={false} className="aspect-[4/5]" />
        <span className="absolute left-3 top-3 flex items-center gap-1.5 bg-ink px-2.5 py-1.5 text-sm font-semibold text-white">
          <Play aria-hidden="true" className="size-3.5 fill-current" /> Video
        </span>
      </div>
      <div className="absolute bottom-[9%] right-[8%] w-[56%] rotate-5 border-[6px] border-white transition-[rotate,translate] duration-500 ease-cut group-hover:translate-x-2 group-hover:rotate-9">
        <div className="overflow-clip">
          <MediaFrame slot="featurePhoto" sizes="(min-width: 1024px) 220px, 50vw" label={false} className="aspect-[4/5] scale-110 blur-md" />
        </div>
        <span className="absolute inset-0 m-auto flex h-fit w-fit items-center gap-2 bg-white px-3.5 py-2.5 font-bold text-ink">
          <Lock aria-hidden="true" className="size-4" /> For you
        </span>
      </div>
    </>
  );
}

// Only what the app does today: no voice or video calls.
const FEATURES: { kind: string; title: string; text: string; panel: string; art: ReactNode }[] = [
  {
    kind: 'Characters',
    title: 'The same her, every time',
    text: 'One face, one city, one temper. She’s recognisably herself in every photo and every reply.',
    panel: 'bg-[#e3dcda]',
    art: <CharacterArt />,
  },
  {
    kind: 'Chat',
    title: 'She picks up where you left off',
    text: 'Talk in Hinglish, Hindi or English. She remembers what you told her, and brings it up when it matters.',
    panel: 'bg-red',
    art: <ChatArt />,
  },
  {
    kind: 'Photos and video',
    title: 'She sends you something',
    text: 'Photos and videos land right in your chat when the mood is right. They arrive blurred. Unlocking is up to you.',
    panel: 'bg-ink',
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
        <ul className="mt-12 grid gap-x-8 gap-y-14 sm:mt-14 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.kind} className="group grid items-center gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-1 lg:content-start">
              <div className={`relative aspect-[1/1.08] overflow-clip ${f.panel}`}>{f.art}</div>
              <div>
                <p>{f.kind}</p>
                <h3 className="title-sm mt-2">{f.title}</h3>
                <p className="mt-4 text-lg leading-relaxed">{f.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
