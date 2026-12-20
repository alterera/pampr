'use client';

import type { LimitSettings, SubscriptionPlan } from '@pampr/contracts';
import { Save } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Notice, Toggle } from '@/components/ui';
import { inr, PLAN_ORDER } from '@/lib/plans';
import { Card, errMsg, Field, ghost, input, SaveBar } from './ui';

export function usePlans() {
  const { call } = useApp();
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    () =>
      call<SubscriptionPlan[]>('/admin/plans')
        .then((p) => setPlans([...p].sort((x, y) => PLAN_ORDER.indexOf(x.code) - PLAN_ORDER.indexOf(y.code))))
        .catch((e: unknown) => setError(errMsg(e))),
    [call],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return { plans, error, load };
}

/** Admin → Plans and limits. Discounts are measured against buying the 1-month plan for the same days. */
export function PlansAndLimits() {
  const { plans, error, load } = usePlans();
  return (
    <>
      {error && <Notice>{error}</Notice>}
      {!plans && !error && <div className="wait h-64" />}
      {plans && (
        <Card title="Premium plans" hint="Shown as unlimited chat, with the number of messages as the fair-use limit. The price has to cover them: see Budgets under Costs and profit.">
          <ul className="flex flex-col divide-y divide-rule">
            {plans.map((p) => (
              <PlanRow key={`${p.code}-${p.priceInr}-${p.messages}-${p.badge}-${p.isActive}`} plan={p} onSaved={load} />
            ))}
          </ul>
        </Card>
      )}
      <LimitsCard />
    </>
  );
}

function PlanRow({ plan, onSaved }: { plan: SubscriptionPlan; onSaved: () => Promise<void> }) {
  const { call } = useApp();
  const [price, setPrice] = useState(String(plan.priceInr));
  const [messages, setMessages] = useState(String(plan.messages));
  const [badge, setBadge] = useState(plan.badge ?? '');
  const [active, setActive] = useState(plan.isActive);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = Number(price);
  const total = Number(messages);
  const whole = (x: number) => Number.isInteger(x) && x >= 1;
  const valid = whole(n) && whole(total);
  const dirty = n !== plan.priceInr || total !== plan.messages || badge !== (plan.badge ?? '') || active !== plan.isActive;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await call(`/admin/plans/${plan.code}`, { method: 'PATCH', body: { priceInr: n, messages: total, badge: badge || null, isActive: active } });
      await onSaved();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="grid grid-cols-2 items-end gap-x-3 gap-y-4 py-5 first:pt-0 last:pb-0 lg:grid-cols-[1.2fr_1fr_1fr_1.3fr_auto_auto]">
      <p className="col-span-2 lg:col-span-1 lg:pb-2">
        <span className="block font-medium text-fg">{plan.label}</span>
        <span className="text-sm">
          {inr(plan.perDayInr)} a day{plan.discountPct > 0 && `, ${plan.discountPct}% off`}
        </span>
      </p>
      <Field label="Price (₹)">
        <input className={input} type="number" min={1} aria-label={`${plan.label} price`} aria-invalid={!whole(n)} value={price} onChange={(e) => setPrice(e.target.value)} />
      </Field>
      <Field label="Messages">
        <input className={input} type="number" min={1} aria-label={`${plan.label} messages`} aria-invalid={!whole(total)} value={messages} onChange={(e) => setMessages(e.target.value)} />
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
  { key: 'premiumDailyMessages', label: 'Premium, most in one day', hint: 'Only there to stop bots. People use their messages on any day.' },
  { key: 'freeMediaTrial', label: 'Free chat photos to try', hint: 'Once per person.' },
];

/** How much everyone may send, and whether companions may write first. */
function LimitsCard() {
  const { call, toast } = useApp();
  const [saved, setSaved] = useState<LimitSettings | null>(null);
  const [v, setV] = useState<LimitSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const show = useCallback((s: LimitSettings) => {
    setSaved(s);
    setV(s);
  }, []);
  useEffect(() => {
    call<LimitSettings>('/admin/billing')
      .then(show)
      .catch((e: unknown) => setError(errMsg(e)));
  }, [call, show]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      show(await call<LimitSettings>('/admin/billing', { method: 'PATCH', body: v }));
      toast('Saved.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  if (!v) return error ? <Notice>{error}</Notice> : <div className="wait h-64" />;
  return (
    <form onSubmit={save} className="flex flex-col gap-8">
      <Card title="Limits">
        <div className="flex flex-col gap-6">
          <div className="grid gap-5 sm:grid-cols-2">
            {LIMITS.map(({ key, label, hint }) => (
              <Field key={key} label={label} hint={hint}>
                <input className={input} type="number" min={0} value={v[key]} onChange={(e) => setV({ ...v, [key]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
              </Field>
            ))}
          </div>
          <div className="flex items-center justify-between gap-4">
            <p>
              <span className="text-fg">Companions write first.</span> At most once a day, only to people they’ve chatted with this week.
            </p>
            <Toggle checked={v.companionsWriteFirst} onChange={(companionsWriteFirst) => setV({ ...v, companionsWriteFirst })} label="Companions write first" />
          </div>
        </div>
      </Card>
      <SaveBar dirty={JSON.stringify(v) !== JSON.stringify(saved)} busy={busy} error={error} onReset={() => setV(saved)} />
    </form>
  );
}
