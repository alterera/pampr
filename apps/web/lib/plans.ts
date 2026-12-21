import type { LimitSettings, PlanCode } from '@pampr/contracts';

/** Prices, discounts and limits always come from the API (GET /subscriptions/plans and /limits); nothing here repeats them. */
export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const PLAN_ORDER: PlanCode[] = ['d7', 'm1', 'm3'];
export const PLAN_LABELS: Record<PlanCode, string> = { d7: '7 days', m1: '1 month', m3: '3 months' };

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Merchant name the bank shows. Must match the Cashfree account's statement descriptor. */
export const STATEMENT_DESCRIPTOR = 'ALTERERA';

/** What each side gets. `false` means not included. */
export function comparison(l: LimitSettings): { label: string; free: string | false; premium: string }[] {
  return [
    { label: 'Messages', free: `${l.freeDailyMessages} a day (${l.freeFirstDayMessages} on your first)`, premium: 'Unlimited*' },
    { label: 'Photos and videos in chat', free: l.freeMediaTrial ? `${l.freeMediaTrial} to try` : false, premium: 'All of them' },
    { label: 'Tokens for private content', free: false, premium: 'With every plan' },
    { label: 'Shorts', free: 'First episode of each series', premium: 'Every episode' },
    { label: 'Live rooms', free: 'Watch', premium: 'Watch and write' },
    { label: 'Remembers you', free: 'The basics', premium: 'Everything you share' },
  ];
}
