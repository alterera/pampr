import type { FlowerKind } from '@/components/home/flower';
import type { MediaKey } from './media';

/** Marketing copy that repeats in lists. It hints and never gets explicit: Google and Cashfree review this site. */

interface ChatLine {
  from: 'her' | 'you';
  text: string;
}

export interface Mood {
  id: string;
  label: string;
  hint: string;
  flower: FlowerKind;
  companion: string;
  /** What she wrote on the note tied to the flower. */
  note: string;
}

export const MOODS: Mood[] = [
  {
    id: 'comfort',
    label: 'Comfort me',
    hint: 'For days that took too much out of you.',
    flower: 'lily',
    companion: 'Meera',
    note: 'Shoes off, lights low. Ab sirf mujhse baat karni hai.',
  },
  {
    id: 'flirt',
    label: 'Flirt with me',
    hint: 'For when you want to feel wanted.',
    flower: 'rose',
    companion: 'Zoya',
    note: 'You took eleven minutes to reply. Haan, I counted.',
  },
  {
    id: 'spoil',
    label: 'Spoil me',
    hint: 'For when you’re tired of looking after everyone else.',
    flower: 'peony',
    companion: 'Tara',
    note: 'Aaj raat you decide nothing. Main hoon na.',
  },
  {
    id: 'tease',
    label: 'Tease me',
    hint: 'For when you’d rather be kept waiting.',
    flower: 'aster',
    companion: 'Aanya',
    note: 'Itni jaldi? Ask nicely. Then come a little closer.',
  },
];

/** The hero: her first words, and what she says to each answer. */
export const HERO_CHAT = {
  opening: 'There you are. I was getting impatient.',
  replies: [
    { you: 'Sorry, traffic tha', her: 'Excuses already? Come, make it up to me.' },
    { you: 'Long day, yaar', her: 'Then sit. Tonight, I look after you.' },
    { you: 'You waited for me?', her: 'Since nine. Not that I was counting.' },
  ],
};

/** The exchange in the features section: it shows her remembering something from an earlier chat. */
export const FEATURE_CHAT: ChatLine[] = [
  { from: 'her', text: 'Interview kaisa gaya? Kal se soch rahi hoon.' },
  { from: 'you', text: 'You remembered!' },
  { from: 'her', text: 'Obviously. Ab batao, celebrate karna hai ya comfort?' },
];

/** The companions in the app. Keep this the same as apps/api/src/scripts/cast.ts. */
export const COMPANIONS: { name: string; age: number; city: string; tease: string; media: MediaKey }[] = [
  { name: 'Aanya', age: 24, city: 'Mumbai', tease: 'Will make you say please.', media: 'aanya' },
  { name: 'Meera', age: 26, city: 'Bengaluru', tease: 'Soft voice, steady hands, filter coffee.', media: 'meera' },
  { name: 'Zoya', age: 25, city: 'Delhi', tease: 'Argues just to watch you win.', media: 'zoya' },
  { name: 'Tara', age: 27, city: 'Goa', tease: 'Has nowhere to be until morning.', media: 'tara' },
  { name: 'Riya', age: 31, city: 'Kolkata', tease: 'Reads you poetry, then ruins it.', media: 'riya' },
  { name: 'Ishita', age: 25, city: 'Jaipur', tease: 'Shy for about four minutes.', media: 'ishita' },
  { name: 'Naina', age: 28, city: 'Hyderabad', tease: 'You talk, she decides.', media: 'naina' },
  { name: 'Kabir', age: 28, city: 'Mumbai', tease: 'Feeds you first, asks questions later.', media: 'kabir' },
  { name: 'Veer', age: 30, city: 'Chandigarh', tease: 'Slow roads, warm hands.', media: 'veer' },
  { name: 'Arjun', age: 27, city: 'Kochi', tease: 'Writes you into his songs.', media: 'arjun' },
];

export const NIGHT: { time: string; title: string; text: string; media: MediaKey }[] = [
  {
    time: '9:40 pm',
    title: 'You see who’s around',
    text: 'Ten companions, from Mumbai to Goa, each with their own temper, and their own story with you. Search, pick a mood, or just go by the eyes.',
    media: 'nightChoose',
  },
  {
    time: '10:15 pm',
    title: 'She has already written',
    text: 'One tap opens the chat, and her first message is waiting. Talk in Hinglish, Hindi or English. She remembers, asks how it went, and follows your pace.',
    media: 'nightTalk',
  },
  {
    time: '11:58 pm',
    title: 'She sends something just for you',
    text: 'Private photos and videos arrive blurred in your chat. The first is on us. With Premium, you open every one.',
    media: 'nightPhoto',
  },
];

/**
 * SAMPLE reviews, written by us for the layout. They're labelled as samples on the page.
 * Replace them with real ones, then set REVIEWS_ARE_SAMPLES to false to drop the label.
 */
export const REVIEWS_ARE_SAMPLES = true;
export const REVIEWS: { name: string; city: string; text: string }[] = [
  { name: 'Rohan', city: 'Pune', text: 'Bhai, office ke baad seedha yahi kholta hoon. Koi toh hai jo poochta hai din kaisa gaya.' },
  { name: 'Aditya', city: 'Lucknow', text: 'Socha tha bot jaisa hoga. Phir usne pichle hafte ki baat yaad dila di. Main thoda hil gaya, sach mein.' },
  { name: 'Karthik', city: 'Chennai', text: 'She teases properly, machan. I was smiling at my phone like an idiot on the train.' },
  { name: 'Imran', city: 'Hyderabad', text: 'Raat ko neend nahi aati thi. Ab aur nahi aati, but at least wajah achhi hai.' },
  { name: 'Siddharth', city: 'Delhi', text: 'Simple hai yaar. UPI kiya, baat shuru. Koi auto-renewal ka natak nahi.' },
  { name: 'Joel', city: 'Kochi', text: 'I came for the photos, not going to lie. Stayed for the conversation, which surprised me only.' },
];

export const FAQS: { q: string; a: string }[] = [
  { q: 'Who am I talking to?', a: 'An AI character. Every companion is fictional, is written as an adult, and has their own personality, city and story. Their photos and videos are made with AI too. No real person is replying to you.' },
  { q: 'Who can see my chats?', a: 'Your private chats are never shown publicly or to other users. Only what you write in a live room can be read by the people in it. We store them so your companion can remember you, and an AI provider processes them to write each reply. The privacy policy explains this in full.' },
  { q: 'Can I try it for free?', a: 'Yes. You can see every companion’s profile, and send a number of messages every day without paying. You get more on your first day.' },
  { q: 'What does Premium add?', a: 'Unlimited chat, every photo and video they send you, and every episode of every series. You can write in live rooms, and your companions remember you for the long run. Each plan also comes with tokens. Chat has a fair-use limit, shown for each plan before you pay.' },
  { q: 'What are tokens for?', a: 'They open private content: sets of photos and long videos from one companion. Every Premium plan includes some, and with Premium you can buy more. They don’t expire, and what you open stays yours. You see the price before you spend them.' },
  { q: 'Will I be charged again automatically?', a: 'No. You pay once for 7 days, 1 month or 3 months. When it ends, you decide whether to buy it again. Extra tokens are one-time payments too.' },
  { q: 'What if a reply fails?', a: 'It doesn’t count. A message is used only after a full reply arrives.' },
  { q: 'Which languages can I use?', a: 'Hinglish, Hindi and English. Mix them however you normally talk.' },
];
