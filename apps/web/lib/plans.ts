import { Coins, Image as ImageIcon, MessageCircle, Radio, Video, type LucideIcon } from 'lucide-react';
import type { PlanCode } from '@pampr/contracts';

/**
 * Premium page copy and helpers. Prices and discounts come from the API
 * (GET /subscriptions/plans); nothing here should hardcode a price.
 */
export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const PLAN_LABELS: Record<PlanCode, string> = { m1: '1 Month', m3: '3 Months', m6: '6 Months', m12: '12 Months' };
export const PLAN_ORDER: PlanCode[] = ['m12', 'm6', 'm3', 'm1'];

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Merchant name the bank shows. Must match the Cashfree account's statement descriptor. */
export const STATEMENT_DESCRIPTOR = 'ALTERERA';

export interface Benefit {
  icon: LucideIcon;
  label: string;
  /** 'soon' renders disabled with a "Coming soon" tag until the feature ships. */
  status: 'live' | 'soon';
}

export const BENEFITS: Benefit[] = [
  { icon: MessageCircle, label: 'Unlimited Text Messages', status: 'live' },
  { icon: Coins, label: '100 Tokens per month', status: 'live' },
  { icon: ImageIcon, label: 'Free 18+ photo unlocks in chat', status: 'live' },
  { icon: Video, label: 'Free 18+ video unlocks in chat', status: 'live' },
  { icon: Radio, label: 'Full Live Actions', status: 'soon' },
];

/** Social proof. Replace with real figures before launch: invented numbers are a misleading claim. */
export const SOCIAL_PROOF = { users: '5K+', ratings: '500+' };

export interface Review {
  name: string;
  rating: number;
  text: string;
}

/** PLACEHOLDER copy for layout only. Replace with real, attributable user reviews before launch. */
export const REVIEWS: Review[] = [
  { name: 'Rahul', rating: 5, text: 'The conversations feel natural and she actually remembers what we talked about last week.' },
  { name: 'Arjun', rating: 5, text: 'Unlimited messages was the reason I upgraded. Worth it for the yearly plan.' },
  { name: 'Vikram', rating: 4, text: 'Replies are quick and every companion has a real personality.' },
  { name: 'Sameer', rating: 5, text: 'I never have to think about running out of credits anymore.' },
  { name: 'Karan', rating: 5, text: 'Paid with UPI in seconds, and nothing renews behind my back. Love that.' },
];
