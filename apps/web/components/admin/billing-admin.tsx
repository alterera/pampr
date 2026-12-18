'use client';

import { Check, ChevronDown, Crown, Dices, Pencil, Plus, Save, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { formatDate, inr, PLAN_LABELS, PLAN_ORDER } from '@/lib/plans';
import type { AdminCoupon, AdminSubscription, CouponRedemption, CouponType, PlanCode, SubscriptionPlan } from '@pampr/contracts';
import { Card, errMsg, Field, ghost, input, primary } from './ui';

/** Admin → Billing: Premium pricing, promo codes, manual Premium. */
export function BillingAdmin() {
  const { call } = useApp();
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [base, setBase] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      Promise.all([call<{ basePriceInr: number }>('/admin/billing'), call<SubscriptionPlan[]>('/admin/plans')])
        .then(([b, p]) => {
          setBase(b.basePriceInr);
          setPlans([...p].sort((x, y) => PLAN_ORDER.indexOf(x.code) - PLAN_ORDER.indexOf(y.code)));
        })
        .catch((e: unknown) => setError(errMsg(e))),
    [call],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      {error && <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>}
      {plans && base !== null ? (
        <>
          <PricingCard base={base} plans={plans} onChanged={load} />
          <MediaBillingCard />
          <CouponsCard plans={plans} />
          <PremiumCard />
        </>
      ) : (
        !error && <div className="h-64 animate-pulse rounded-3xl bg-white/5" />
      )}
    </div>
  );
}

// ---------- Chat media ----------

interface MediaBilling {
  premiumMonthlyMedia: number;
  defaultImageUnlockPrice: number;
  defaultVideoUnlockPrice: number;
}

function MediaBillingCard() {
  const { call } = useApp();
  const [v, setV] = useState<MediaBilling | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<MediaBilling & { basePriceInr: number }>('/admin/billing')
      .then(({ premiumMonthlyMedia, defaultImageUnlockPrice, defaultVideoUnlockPrice }) => setV({ premiumMonthlyMedia, defaultImageUnlockPrice, defaultVideoUnlockPrice }))
      .catch((e: unknown) => setMsg(errMsg(e)));
  }, [call]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!v) return;
    setBusy(true);
    setMsg(null);
    try {
      setV(await call<MediaBilling>('/admin/billing/media', { method: 'PATCH', body: v }));
      setMsg('Saved');
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const num = (k: keyof MediaBilling) => ({
    value: v?.[k] ?? 0,
    onChange: (e: { target: { value: string } }) => setV((x) => (x ? { ...x, [k]: Math.max(0, Math.floor(Number(e.target.value) || 0)) } : x)),
  });

  return (
    <Card title="Photos & videos in chat">
      {!v ? (
        msg ? <p className="text-sm text-red-300">{msg}</p> : <div className="h-20 animate-pulse rounded-2xl bg-white/5" />
      ) : (
        <form onSubmit={save} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Premium unlocks / month" hint="Photos and videos each count as 1. After that, Premium users pay credits.">
              <input className={input} type="number" min={0} {...num('premiumMonthlyMedia')} />
            </Field>
            <Field label="Default photo price (credits)" hint="For new library items; editable per item.">
              <input className={input} type="number" min={0} {...num('defaultImageUnlockPrice')} />
            </Field>
            <Field label="Default video price (credits)">
              <input className={input} type="number" min={0} {...num('defaultVideoUnlockPrice')} />
            </Field>
          </div>
          <div className="flex items-center gap-3">
            <button className={primary} disabled={busy}>
              <Save className="size-4" /> Save
            </button>
            {msg && <span className="text-sm text-zinc-300">{msg}</span>}
          </div>
        </form>
      )}
    </Card>
  );
}

// ---------- Pricing ----------

function PricingCard({ base, plans, onChanged }: { base: number; plans: SubscriptionPlan[]; onChanged: () => Promise<void> }) {
  const { call } = useApp();
  const [baseDraft, setBaseDraft] = useState(String(base));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function saveBase(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await call('/admin/billing', { method: 'PATCH', body: { basePriceInr: Number(baseDraft) } });
      await onChanged();
      setMsg({ ok: true, text: 'Base price saved. The 1-month plan now costs the same.' });
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Premium pricing">
      <div className="flex flex-col gap-5">
        <form onSubmit={saveBase} className="flex flex-wrap items-end gap-3">
          <Field label="Base price (₹ / month)" hint="The 1-month plan always costs this. Longer plans are discounted from base × months.">
            <input className={`${input} w-40`} type="number" min={1} value={baseDraft} onChange={(e) => setBaseDraft(e.target.value)} />
          </Field>
          <button className={primary} disabled={saving || Number(baseDraft) === base || Number(baseDraft) < 1}>
            <Save className="size-4" /> Save base
          </button>
        </form>
        {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="pb-2 font-medium">Plan</th>
                <th className="pb-2 font-medium">List price</th>
                <th className="pb-2 font-medium">Charged per cycle</th>
                <th className="pb-2 font-medium">Discount</th>
                <th className="pb-2 font-medium">Badge</th>
                <th className="pb-2 font-medium">Active</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {plans.map((p) => (
                <PlanRow key={`${p.code}-${p.priceInr}-${base}`} plan={p} base={base} onSaved={onChanged} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}

function PlanRow({ plan, base, onSaved }: { plan: SubscriptionPlan; base: number; onSaved: () => Promise<void> }) {
  const { call } = useApp();
  const [price, setPrice] = useState(String(plan.priceInr));
  const [badge, setBadge] = useState(plan.badge ?? '');
  const [active, setActive] = useState(plan.isActive);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = plan.intervalMonths === 1;
  const list = base * plan.intervalMonths;
  const n = Number(price);
  const valid = Number.isInteger(n) && n >= 1 && n <= list;
  const pct = valid ? Math.round((1 - n / list) * 100) : null;
  const dirty = n !== plan.priceInr || badge !== (plan.badge ?? '') || active !== plan.isActive;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await call(`/admin/plans/${plan.code}`, {
        method: 'PATCH',
        body: { ...(locked ? {} : { priceInr: n }), badge: badge || null, isActive: active },
      });
      await onSaved();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr className="align-top">
      <td className="py-3 pr-3 font-medium text-white">{plan.label}</td>
      <td className="py-3 pr-3 text-zinc-400">{inr(list)}</td>
      <td className="py-3 pr-3">
        <input
          className={`${input} w-28 ${!valid ? 'border-red-500/60' : ''}`}
          type="number"
          min={1}
          max={list}
          value={price}
          disabled={locked}
          title={locked ? 'Set by the base price' : undefined}
          onChange={(e) => setPrice(e.target.value)}
        />
        <p className="mt-1 text-[11px] text-zinc-500">{valid ? `${inr(Math.round(n / plan.intervalMonths))}/month` : `Max ${inr(list)}`}</p>
        {error && <p className="mt-1 text-[11px] text-red-400">{error}</p>}
      </td>
      <td className="py-3 pr-3">
        {pct !== null && pct > 0 ? <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">{pct}% off</span> : <span className="text-zinc-500">—</span>}
      </td>
      <td className="py-3 pr-3">
        <input className={`${input} w-32`} value={badge} maxLength={24} placeholder="e.g. Best Value" onChange={(e) => setBadge(e.target.value)} />
      </td>
      <td className="py-3 pr-3">
        <Toggle checked={active} onChange={setActive} label={`${plan.label} active`} />
      </td>
      <td className="py-3 text-right">
        <button className={ghost} disabled={!dirty || !valid || saving} onClick={save}>
          <Save className="size-4" /> Save
        </button>
      </td>
    </tr>
  );
}

function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40 ${checked ? 'bg-emerald-500' : 'bg-white/15'}`}
    >
      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

// ---------- Coupons ----------

/** Mirrors the server's maths for the live preview (the server stays the source of truth). */
function previewDiscount(type: CouponType, value: number, cap: number | null, price: number) {
  let d = type === 'PERCENT' ? Math.floor((price * value) / 100) : value;
  if (type === 'PERCENT' && cap) d = Math.min(d, cap);
  return Math.max(0, Math.min(d, price - 1));
}

const describe = (c: Pick<AdminCoupon, 'type' | 'value' | 'maxDiscountInr'>) =>
  c.type === 'PERCENT' ? `${c.value}% off${c.maxDiscountInr ? ` (max ${inr(c.maxDiscountInr)})` : ''}` : `${inr(c.value)} off`;

function couponState(c: AdminCoupon): { label: string; tone: string } {
  const now = Date.now();
  if (!c.isActive) return { label: 'Paused', tone: 'bg-white/10 text-zinc-400' };
  if (c.expiresAt && new Date(c.expiresAt).getTime() <= now) return { label: 'Expired', tone: 'bg-red-500/10 text-red-300' };
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { label: 'Scheduled', tone: 'bg-sky-500/10 text-sky-300' };
  if (c.maxRedemptions != null && c.redeemedCount + c.reservedCount >= c.maxRedemptions) return { label: 'Used up', tone: 'bg-amber-400/10 text-amber-300' };
  return { label: 'Live', tone: 'bg-emerald-400/15 text-emerald-300' };
}

function CouponsCard({ plans }: { plans: SubscriptionPlan[] }) {
  const { call } = useApp();
  const [coupons, setCoupons] = useState<AdminCoupon[] | null>(null);
  const [editing, setEditing] = useState<AdminCoupon | 'new' | null>(null);
  const [openRedemptions, setOpenRedemptions] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      call<AdminCoupon[]>('/admin/coupons')
        .then(setCoupons)
        .catch((e: unknown) => setError(errMsg(e))),
    [call],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(c: AdminCoupon, isActive: boolean) {
    setCoupons((list) => list?.map((x) => (x.id === c.id ? { ...x, isActive } : x)) ?? null);
    try {
      await call(`/admin/coupons/${c.id}`, { method: 'PATCH', body: { isActive } });
    } catch (e) {
      setError(errMsg(e));
      void load();
    }
  }

  return (
    <Card
      title="Promo codes"
      action={
        <button className={ghost} onClick={() => setEditing('new')}>
          <Plus className="size-4" /> New code
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <PolicyNote />
        {error && <p className="text-sm text-red-400">{error}</p>}
        {editing && (
          <CouponForm
            key={editing === 'new' ? 'new' : editing.id}
            existing={editing === 'new' ? undefined : editing}
            plans={plans}
            onCancel={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await load();
            }}
          />
        )}
        {!coupons && !error && <div className="h-24 animate-pulse rounded-2xl bg-white/5" />}
        {coupons?.length === 0 && !editing && <p className="rounded-2xl bg-white/5 p-4 text-sm text-zinc-400">No promo codes yet.</p>}
        <ul className="flex flex-col gap-2">
          {coupons?.map((c) => {
            const state = couponState(c);
            const used = c.redeemedCount + c.reservedCount;
            return (
              <li key={c.id} className="rounded-2xl border border-white/10 bg-white/[0.03]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold tracking-wider text-white">{c.code}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${state.tone}`}>{state.label}</span>
                    </div>
                    <p className="text-xs text-zinc-400">
                      {describe(c)} · {c.planCodes.map((p) => PLAN_LABELS[p]).join(', ')}
                      {c.newSubscribersOnly && ' · new subscribers'}
                      {c.expiresAt && ` · until ${formatDate(c.expiresAt)}`}
                    </p>
                  </div>
                  <div className="text-right text-xs text-zinc-400">
                    <p className="text-sm font-semibold text-white">
                      {used}
                      {c.maxRedemptions != null && <span className="text-zinc-500"> / {c.maxRedemptions}</span>}
                    </p>
                    <p>{c.reservedCount > 0 ? `${c.reservedCount} pending` : `${c.perUserLimit}× per user`}</p>
                  </div>
                  <Toggle checked={c.isActive} onChange={(v) => void toggle(c, v)} label={`${c.code} active`} />
                  <div className="flex gap-1">
                    <button className="rounded-full p-2 text-zinc-400 hover:bg-white/10 hover:text-white" onClick={() => setEditing(c)} aria-label={`Edit ${c.code}`}>
                      <Pencil className="size-4" />
                    </button>
                    <button
                      className="rounded-full p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
                      onClick={() => setOpenRedemptions((o) => (o === c.id ? null : c.id))}
                      aria-expanded={openRedemptions === c.id}
                      aria-label={`Redemptions for ${c.code}`}
                    >
                      <ChevronDown className={`size-4 transition-transform ${openRedemptions === c.id ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>
                {openRedemptions === c.id && <Redemptions couponId={c.id} />}
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}

function PolicyNote() {
  return (
    <details className="group rounded-2xl border border-sky-500/20 bg-sky-500/5 p-3 text-sm text-zinc-300">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-sky-200">
        <ShieldCheck className="size-4" /> Abuse protection (always on)
        <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" />
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-zinc-400">
        <li>Premium is a one-time payment (no auto-renewal), so a code discounts that one purchase.</li>
        <li>Each account can use a code at most “per user” times. Pending checkouts hold a slot for 15 minutes.</li>
        <li>“New subscribers only” rejects anyone who has ever had Premium.</li>
        <li>The total cap is enforced with a database lock, so parallel checkouts can’t overshoot it.</li>
        <li>10 wrong or expired codes in 10 minutes locks that user out of promo checks for a while.</li>
        <li>Unknown, paused and not-yet-started codes all show the same “invalid” message. A payment never goes below ₹1.</li>
      </ul>
    </details>
  );
}

const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
const randomCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return `PAMPR-${Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => chars[n % chars.length]).join('')}`;
};

function CouponForm({
  existing,
  plans,
  onCancel,
  onSaved,
}: {
  existing?: AdminCoupon;
  plans: SubscriptionPlan[];
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const { call } = useApp();
  const [code, setCode] = useState(existing?.code ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [type, setType] = useState<CouponType>(existing?.type ?? 'PERCENT');
  const [value, setValue] = useState(String(existing?.value ?? 20));
  const [cap, setCap] = useState(existing?.maxDiscountInr ? String(existing.maxDiscountInr) : '');
  const [planCodes, setPlanCodes] = useState<PlanCode[]>(existing?.planCodes ?? ['m1', 'm3', 'm6', 'm12']);
  const [startsAt, setStartsAt] = useState(toLocalInput(existing?.startsAt ?? null));
  const [expiresAt, setExpiresAt] = useState(toLocalInput(existing?.expiresAt ?? null));
  const [maxRedemptions, setMaxRedemptions] = useState(existing?.maxRedemptions ? String(existing.maxRedemptions) : '');
  const [perUserLimit, setPerUserLimit] = useState(String(existing?.perUserLimit ?? 1));
  const [newOnly, setNewOnly] = useState(existing?.newSubscribersOnly ?? true);
  const [active, setActive] = useState(existing?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const v = Number(value) || 0;
  const capN = type === 'PERCENT' && cap ? Number(cap) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      description,
      type,
      value: v,
      maxDiscountInr: capN,
      planCodes,
      startsAt: fromLocalInput(startsAt),
      expiresAt: fromLocalInput(expiresAt),
      maxRedemptions: maxRedemptions ? Number(maxRedemptions) : null,
      perUserLimit: Number(perUserLimit) || 1,
      newSubscribersOnly: newOnly,
      isActive: active,
    };
    try {
      if (existing) await call(`/admin/coupons/${existing.id}`, { method: 'PATCH', body });
      else await call('/admin/coupons', { body: { ...body, code } });
      await onSaved();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  }

  const togglePlan = (p: PlanCode) => setPlanCodes((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-rose-500/30 bg-rose-500/[0.04] p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-white">{existing ? `Edit ${existing.code}` : 'New promo code'}</h3>
        <button type="button" onClick={onCancel} className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Code" hint={existing ? 'Codes can’t be changed once created.' : 'Letters, numbers and dashes, 4–24 characters.'}>
          <div className="flex gap-2">
            <input
              className={`${input} font-mono uppercase tracking-wider`}
              value={code}
              disabled={!!existing}
              required
              minLength={4}
              maxLength={24}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
              placeholder="DIWALI25"
            />
            {!existing && (
              <button type="button" className={ghost} onClick={() => setCode(randomCode())} title="Generate a random code">
                <Dices className="size-4" />
              </button>
            )}
          </div>
        </Field>
        <Field label="Internal note" hint="Shown to the user next to the code.">
          <input className={input} value={description} maxLength={120} onChange={(e) => setDescription(e.target.value)} placeholder="Diwali launch offer" />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Discount type">
          <div className="flex rounded-xl border border-white/10 bg-white/5 p-1">
            {(['PERCENT', 'FLAT'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`flex-1 rounded-lg py-1.5 text-sm font-semibold transition ${type === t ? 'bg-white text-zinc-900' : 'text-zinc-300'}`}
              >
                {t === 'PERCENT' ? 'Percent' : 'Flat ₹'}
              </button>
            ))}
          </div>
        </Field>
        <Field label={type === 'PERCENT' ? 'Percent off' : 'Rupees off'}>
          <input className={input} type="number" min={1} max={type === 'PERCENT' ? 100 : undefined} required value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="Max discount (₹)" hint={type === 'PERCENT' ? 'Optional cap.' : 'Percent codes only.'}>
          <input className={input} type="number" min={1} value={cap} disabled={type !== 'PERCENT'} onChange={(e) => setCap(e.target.value)} placeholder="No cap" />
        </Field>
      </div>

      <Field label="Works on plans">
        <div className="flex flex-wrap gap-2">
          {PLAN_ORDER.map((p) => {
            const on = planCodes.includes(p);
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                onClick={() => togglePlan(p)}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${on ? 'border-rose-500 bg-rose-500/15 text-white' : 'border-white/10 text-zinc-400 hover:border-white/25'}`}
              >
                {on && <Check className="size-3.5" />} {PLAN_LABELS[p]}
              </button>
            );
          })}
        </div>
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Starts (optional)">
          <input className={input} type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        </Field>
        <Field label="Ends (optional)">
          <input className={input} type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </Field>
        <Field label="Total uses" hint="Across all users. Blank = unlimited.">
          <input className={input} type="number" min={1} value={maxRedemptions} onChange={(e) => setMaxRedemptions(e.target.value)} placeholder="Unlimited" />
        </Field>
        <Field label="Uses per user">
          <input className={input} type="number" min={1} max={100} required value={perUserLimit} onChange={(e) => setPerUserLimit(e.target.value)} />
        </Field>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:gap-6">
        <label className="flex items-center gap-3 text-sm text-zinc-200">
          <Toggle checked={newOnly} onChange={setNewOnly} label="New subscribers only" /> New subscribers only
        </label>
        <label className="flex items-center gap-3 text-sm text-zinc-200">
          <Toggle checked={active} onChange={setActive} label="Active" /> Active
        </label>
      </div>

      {planCodes.length > 0 && v > 0 && (
        <div className="rounded-xl bg-white/5 p-3 text-xs text-zinc-300">
          <p className="mb-1.5 font-medium text-zinc-400">First payment with this code</p>
          <ul className="grid gap-1 sm:grid-cols-2">
            {plans
              .filter((p) => planCodes.includes(p.code))
              .map((p) => {
                const d = previewDiscount(type, v, capN, p.priceInr);
                return (
                  <li key={p.code}>
                    {p.label}: <s className="text-zinc-500">{inr(p.priceInr)}</s> <span className="font-semibold text-white">{inr(p.priceInr - d)}</span>
                    <span className="text-emerald-300"> (−{inr(d)})</span>
                  </li>
                );
              })}
          </ul>
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button className={primary} disabled={saving || planCodes.length === 0 || (!existing && code.length < 4)}>
          <Save className="size-4" /> {existing ? 'Save changes' : 'Create code'}
        </button>
        <button type="button" className={ghost} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Redemptions({ couponId }: { couponId: string }) {
  const { call } = useApp();
  const [rows, setRows] = useState<CouponRedemption[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<CouponRedemption[]>(`/admin/coupons/${couponId}/redemptions`)
      .then(setRows)
      .catch((e: unknown) => setError(errMsg(e)));
  }, [call, couponId]);

  const tone = { REDEEMED: 'text-emerald-300', RESERVED: 'text-sky-300', RELEASED: 'text-zinc-500' } as const;

  return (
    <div className="border-t border-white/5 px-4 py-3">
      {error && <p className="text-sm text-red-400">{error}</p>}
      {!rows && !error && <div className="h-10 animate-pulse rounded-xl bg-white/5" />}
      {rows?.length === 0 && <p className="text-xs text-zinc-500">Not used yet.</p>}
      {rows && rows.length > 0 && (
        <table className="w-full text-left text-xs">
          <tbody className="divide-y divide-white/5">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="py-1.5 pr-3 text-zinc-200">{r.userEmail}</td>
                <td className="py-1.5 pr-3 text-zinc-400">{PLAN_LABELS[r.planCode]}</td>
                <td className="py-1.5 pr-3 text-emerald-300">−{inr(r.discountInr)}</td>
                <td className={`py-1.5 pr-3 font-medium capitalize ${tone[r.status]}`}>{r.status.toLowerCase()}</td>
                <td className="py-1.5 text-right text-zinc-500">{formatDate(r.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---------- Manual Premium ----------

function PremiumCard() {
  const { call, me, refreshMe } = useApp();
  const [email, setEmail] = useState('');
  const [planCode, setPlanCode] = useState<PlanCode>('m1');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [subs, setSubs] = useState<AdminSubscription[] | null>(null);
  const [query, setQuery] = useState('');
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  const load = useCallback(
    (q = '') =>
      call<AdminSubscription[]>(`/admin/subscriptions${q ? `?email=${encodeURIComponent(q)}` : ''}`)
        .then(setSubs)
        .catch((e: unknown) => setMsg({ ok: false, text: errMsg(e) })),
    [call],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function grant(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const target = email.trim().toLowerCase();
      await call('/admin/subscriptions/grant', { body: { email: target, planCode } });
      setMsg({ ok: true, text: `Premium (${PLAN_LABELS[planCode]}) granted to ${target}.` });
      setEmail('');
      await load(query);
      if (target === me?.email) await refreshMe();
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(s: AdminSubscription) {
    try {
      await call(`/admin/subscriptions/${s.id}/revoke`, { method: 'POST' });
      setConfirmRevoke(null);
      await load(query);
      if (s.userEmail === me?.email) await refreshMe();
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    }
  }

  const statusTone: Record<string, string> = {
    ACTIVE: 'bg-emerald-400/15 text-emerald-300',
    CANCELLED: 'bg-amber-400/10 text-amber-300',
    PENDING: 'bg-sky-500/10 text-sky-300',
    EXPIRED: 'bg-white/10 text-zinc-400',
  };

  return (
    <Card title="Subscriptions">
      <div className="flex flex-col gap-4">
        <form onSubmit={grant} className="flex flex-wrap items-end gap-3">
          <Field label="Grant Premium to (email)" hint="For support and testing while checkout is not live. The user must have signed in once.">
            <input className={`${input} w-72`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" />
          </Field>
          <Field label="Plan">
            <select className={`${input} w-36`} value={planCode} onChange={(e) => setPlanCode(e.target.value as PlanCode)}>
              {PLAN_ORDER.map((p) => (
                <option key={p} value={p} className="bg-zinc-900">
                  {PLAN_LABELS[p]}
                </option>
              ))}
            </select>
          </Field>
          <button className={primary} disabled={busy}>
            <Crown className="size-4" /> Grant
          </button>
          {me?.email && (
            <button type="button" className={ghost} onClick={() => setEmail(me.email)}>
              Use my email
            </button>
          )}
        </form>
        {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load(query.trim());
          }}
          className="flex gap-2"
        >
          <input className={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by email" />
          <button className={ghost}>Search</button>
        </form>

        {!subs && <div className="h-16 animate-pulse rounded-2xl bg-white/5" />}
        {subs?.length === 0 && <p className="text-sm text-zinc-500">No subscriptions found.</p>}
        {subs && subs.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="pb-2 font-medium">User</th>
                  <th className="pb-2 font-medium">Plan</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Until</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {subs.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3 text-zinc-200">
                      {s.userEmail}
                      <span className="block text-[11px] text-zinc-500">
                        {s.provider}
                        {s.couponCode && ` · ${s.couponCode}`}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-zinc-300">{s.plan.label}</td>
                    <td className="py-2 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusTone[s.status]}`}>{s.status.toLowerCase()}</span>
                    </td>
                    <td className="py-2 pr-3 text-zinc-400">{s.currentPeriodEnd ? formatDate(s.currentPeriodEnd) : '—'}</td>
                    <td className="py-2 text-right">
                      {(s.status === 'ACTIVE' || s.status === 'CANCELLED') &&
                        (confirmRevoke === s.id ? (
                          <span className="inline-flex gap-1">
                            <button className="rounded-full bg-red-500/90 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500" onClick={() => void revoke(s)}>
                              Revoke now
                            </button>
                            <button className="rounded-full px-3 py-1 text-xs text-zinc-400 hover:bg-white/10" onClick={() => setConfirmRevoke(null)}>
                              Keep
                            </button>
                          </span>
                        ) : (
                          <button className="rounded-full px-3 py-1 text-xs text-zinc-400 hover:bg-white/10 hover:text-red-300" onClick={() => setConfirmRevoke(s.id)}>
                            Revoke
                          </button>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
