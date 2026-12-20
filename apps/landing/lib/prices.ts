import { API_URL } from './site';

export interface Plan {
  code: string;
  label: string;
  priceInr: number;
  perDayInr: number;
  discountPct: number;
  badge: string | null;
  durationDays: number;
}

interface Limits {
  freeFirstDayMessages: number;
  freeDailyMessages: number;
  freeMediaTrial: number;
  premiumDailyMessages: number;
}

export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Public API data, refreshed hourly. Returns null when the API can't be reached, and the page then shows no numbers. */
async function read<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) });
    return res.ok ? (((await res.json()) as { data?: T }).data ?? null) : null;
  } catch {
    return null;
  }
}

export async function getPrices() {
  const [plans, limits] = await Promise.all([read<Plan[]>('/subscriptions/plans'), read<Limits>('/subscriptions/limits')]);
  const valid = Array.isArray(plans) ? plans.filter((p) => p.priceInr > 0 && p.durationDays > 0) : [];
  return { plans: valid.sort((a, b) => a.durationDays - b.durationDays), limits: limits?.freeDailyMessages ? limits : null };
}
