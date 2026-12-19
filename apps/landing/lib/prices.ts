import { API_URL } from './site';

export interface Pack {
  id: string;
  name: string;
  priceInr: number;
  totalCredits: number;
}

export interface Plan {
  code: string;
  label: string;
  priceInr: number;
  perMonthInr: number;
  discountPct: number;
  monthlyCredits: number;
}

export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Public API data, refreshed hourly. Returns [] when the API can't be reached, and the page then shows no amounts. */
async function list<T>(path: string, valid: (row: T) => boolean): Promise<T[]> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const { data } = (await res.json()) as { data?: T[] };
    return Array.isArray(data) ? data.filter(valid) : [];
  } catch {
    return [];
  }
}

export async function getPrices() {
  const [packs, plans] = await Promise.all([
    list<Pack>('/packages', (p) => p.priceInr > 0 && p.totalCredits > 0),
    list<Plan>('/subscriptions/plans', (p) => p.priceInr > 0 && p.perMonthInr > 0),
  ]);
  return { packs: packs.sort((a, b) => a.priceInr - b.priceInr), plans: plans.sort((a, b) => a.perMonthInr - b.perMonthInr) };
}
