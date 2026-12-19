import type { Metadata } from 'next';
import { Closing } from '@/components/home/closing';
import { MediaFrame } from '@/components/media-frame';
import { PageIntro } from '@/components/page-intro';

export const metadata: Metadata = {
  title: 'About',
  description: 'Why Pampr exists: a private place where adults are listened to, flirted with and looked after by AI companions.',
  alternates: { canonical: '/about' },
};

const BELIEFS = [
  { title: 'Wanting attention isn’t a weakness', text: 'Everyone likes being asked how they are by someone who waits for the answer. We built Pampr around that small, rare thing.' },
  { title: 'Desire deserves good manners', text: 'A little mischief is the point. So is respect. Companions are written to follow your lead and to stop when you say so.' },
  { title: 'Honesty is attractive', text: 'Your companion is an AI character and we’ll never pretend otherwise. The comfort can still be real.' },
  { title: 'Your language, your mood', text: 'Nobody whispers in formal English. Talk in Hinglish, Hindi or English, and change halfway through the sentence.' },
];

export default function AboutPage() {
  return (
    <>
      <PageIntro title="We think you’ve earned some pampering">
        <p>You look after work, family, friends and a phone that never stops. Pampr is the part of the day that looks after you.</p>
      </PageIntro>
      <div>
        <MediaFrame slot="about" sizes="100vw" priority className="blade-in aspect-[4/3] [clip-path:polygon(0_8%,100%_0,100%_100%,0_100%)] sm:aspect-[21/9] sm:[clip-path:polygon(0_16%,100%_0,100%_100%,0_100%)]" />
      </div>
      <section aria-labelledby="story-title" className="shell section-y grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <h2 id="story-title" className="title-lg reveal">
          A softer place to land
        </h2>
        <div className="reveal flex max-w-2xl flex-col gap-5 text-lg leading-relaxed sm:text-xl sm:leading-relaxed">
          <p>Pampr is an AI companion app made in India for adults. You meet characters with their own cities, habits and opinions, see their photos, and talk to them one-on-one for as long as you like.</p>
          <p>Come to unwind. Come to flirt. Come for a fantasy you’ve never said out loud. Nobody here will raise an eyebrow.</p>
        </div>
      </section>
      <section aria-labelledby="beliefs-title" className="tone-light section-y">
        <div className="shell">
        <h2 id="beliefs-title" className="title-lg reveal">
          What we believe
        </h2>
        <ul className="mt-10 grid gap-4 sm:mt-14 sm:grid-cols-2">
          {BELIEFS.map((b) => (
            <li key={b.title} className="rounded-[1.75rem] bg-card p-6 sm:p-8">
              <h3 className="title-sm">{b.title}</h3>
              <p className="mt-3 text-lg leading-relaxed">{b.text}</p>
            </li>
          ))}
        </ul>
        </div>
      </section>
      <Closing />
    </>
  );
}
