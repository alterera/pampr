import { describe, expect, it } from 'vitest';
import { toUsage } from '../ai/usage.js';
import { budgetFor, netInr, tokensFor } from './pricing.js';

const money = { gstPct: 18, feePct: 2 };

describe('what is left of a payment', () => {
  it('takes off GST and the payment fee', () => {
    expect(netInr(99, money)).toBeCloseTo(81.56, 2);
    expect(netInr(299, money)).toBeCloseTo(246.33, 2);
    expect(netInr(699, money)).toBeCloseTo(575.88, 2);
  });

  it('keeps the AI budget below it at every price a promo code can reach', () => {
    for (const plan of [
      { priceInr: 99, aiBudgetInr: 70 },
      { priceInr: 299, aiBudgetInr: 225 },
      { priceInr: 699, aiBudgetInr: 565 },
    ]) {
      for (let paid = 1; paid <= plan.priceInr; paid++) expect(budgetFor(plan, paid)).toBeLessThan(netInr(paid, money));
    }
  });
});

describe('toUsage', () => {
  const messages = [{ role: 'user' as const, content: 'x'.repeat(300) }];

  it('uses the numbers of the provider', () => {
    expect(toUsage('m', messages, 'hi', { usage: { prompt_tokens: 22, completion_tokens: 40 }, x_nanogpt_pricing: { cost: 0.00004 } })).toEqual({
      model: 'm',
      promptTokens: 22,
      completionTokens: 40,
      costUsd: 0.00004,
    });
  });

  it('estimates a reply that was stopped', () => {
    expect(toUsage('m', messages, 'x'.repeat(30), null)).toEqual({ model: 'm', promptTokens: 100, completionTokens: 50, costUsd: null });
  });
});

describe('tokens of a purchase', () => {
  it('are lowered in step with the price, and never raised', () => {
    const plan = { priceInr: 299, tokens: 350 };
    expect(tokensFor(plan, 299)).toBe(350);
    expect(tokensFor(plan, 150)).toBe(175);
    expect(tokensFor(plan, 400)).toBe(350);
    expect(tokensFor({ priceInr: 99, tokens: 69 }, 1)).toBe(0);
  });
});
