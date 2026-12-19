'use client';

import type { LimitSettings, SubscriptionPlan } from '@pampr/contracts';
import { Save } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Toggle } from '@/components/ui';
import { inr } from '@/lib/plans';
import { Card, errMsg, Field, ghost, input, primary } from './ui';

/** What each plan costs. Discounts are measured against buying the 1-month plan for the same days. */
export function PlansCard({ plans, onChanged }: { plans: SubscriptionPlan[]; onChanged: () => Promise<void> }) {
  return (
    <Card title="Premium prices">
      <ul className="flex flex-col divide-y divide-rule">
        {plans.map((p) => (
          <PlanRow key={`${p.code}-${p.priceInr}-${p.badge}-${p.isActive}`} plan={p} onSaved={onChanged} />
        ))}
      </ul>
    </Card>
  );
}

function PlanRow({ plan, onSaved }: { plan: SubscriptionPlan; onSaved: () => Promise<void> }) {
  const { call } = useApp();
  const [price, setPrice] = useState(String(plan.priceInr));
  const [badge, setBadge] = useState(plan.badge ?? '');
  const [active, setActive] = useState(plan.isActive);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = Number(price);
  const valid = Number.isInteger(n) && n >= 1;
  const dirty = n !== plan.priceInr || badge !== (plan.badge ?? '') || active !== plan.isActive;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await call(`/admin/plans/${plan.code}`, { method: 'PATCH', body: { priceInr: n, badge: badge || null, isActive: active } });
      await onSaved();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="grid grid-cols-2 items-end gap-x-3 gap-y-4 py-5 first:pt-0 last:pb-0 lg:grid-cols-[1.3fr_1fr_1.3fr_auto_auto]">
      <p className="col-span-2 lg:col-span-1 lg:pb-2">
        <span className="block font-medium text-fg">{plan.label}</span>
        <span className="text-sm">
          {inr(plan.perDayInr)} a day{plan.discountPct > 0 && `, ${plan.discountPct}% off`}
        </span>
      </p>
      <Field label="Price (₹)">
        <input className={input} type="number" min={1} aria-label={`${plan.label} price`} aria-invalid={!valid} value={price} onChange={(e) => setPrice(e.target.value)} />
      </Field>
      <Field label="Badge">
        <input className={input} aria-label={`${plan.label} badge`} value={badge} maxLength={24} placeholder="None" onChange={(e) => setBadge(e.target.value)} />
      </Field>
      <div className="flex min-h-11 items-center gap-3">
        <Toggle checked={active} onChange={setActive} label={`${plan.label} on sale`} />
        <span aria-hidden>{active ? 'On sale' : 'Off'}</span>
      </div>
      <button className={`${ghost} justify-self-end`} disabled={!dirty || !valid || saving} onClick={() => void save()} aria-label={`Save ${plan.label}`}>
        <Save className="size-4" aria-hidden /> Save
      </button>
      {error && (
        <p role="alert" className="col-span-full text-sm text-bad">
          {error}
        </p>
      )}
    </li>
  );
}

const LIMITS: { key: Exclude<keyof LimitSettings, 'companionsWriteFirst'>; label: string; hint: string }[] = [
  { key: 'freeFirstDayMessages', label: 'Free messages, first day', hint: 'Enough to see if they click.' },
  { key: 'freeDailyMessages', label: 'Free messages, every day after', hint: 'New ones at midnight, Indian time.' },
  { key: 'premiumDailyMessages', label: 'Premium messages a day', hint: 'Sold as unlimited. This stops bots.' },
  { key: 'freeMediaTrial', label: 'Free chat photos to try', hint: 'Once per person.' },
];

/** The free limits, and whether companions may write first. */
export function LimitsCard() {
  const { call } = useApp();
  const [v, setV] = useState<LimitSettings | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<LimitSettings>('/admin/billing')
      .then(setV)
      .catch((e: unknown) => setMsg(errMsg(e)));
  }, [call]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      setV(await call<LimitSettings>('/admin/billing', { method: 'PATCH', body: v }));
      setMsg('Saved.');
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="What’s free">
      {!v ? (
        msg ? <p className="text-bad">{msg}</p> : <div className="wait h-40" />
      ) : (
        <form onSubmit={save} className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {LIMITS.map(({ key, label, hint }) => (
              <Field key={key} label={label} hint={hint}>
                <input className={input} type="number" min={0} value={v[key]} onChange={(e) => setV({ ...v, [key]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
              </Field>
            ))}
          </div>
          <div className="flex items-center justify-between gap-4">
            <p>
              <span className="text-fg">Companions write first.</span> At most once a day, only to people who follow them.
            </p>
            <Toggle checked={v.companionsWriteFirst} onChange={(companionsWriteFirst) => setV({ ...v, companionsWriteFirst })} label="Companions write first" />
          </div>
          <div className="flex items-center gap-3">
            <button className={primary} disabled={busy}>
              <Save className="size-4" /> Save
            </button>
            {msg && <span>{msg}</span>}
          </div>
        </form>
      )}
    </Card>
  );
}
