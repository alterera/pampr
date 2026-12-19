'use client';

import { Check, ChevronDown, Crown, Dices, Pencil, Plus, Save, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { formatDate, inr, PLAN_LABELS, PLAN_ORDER } from '@/lib/plans';
import type { AdminCoupon, AdminSubscription, CouponRedemption, CouponType, PlanCode, SubscriptionPlan } from '@pampr/contracts';
import { Segmented, Toggle } from '@/components/ui';
import { LimitsCard, PlansCard } from './pricing';
import { Card, errMsg, Field, fromLocalInput, ghost, input, primary, toLocalInput } from './ui';

/** Admin → Premium: Premium pricing, promo codes, manual Premium. */
export function BillingAdmin() {
  const { call } = useApp();
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [view, setView] = useState<'prices' | 'codes' | 'members'>('prices');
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

  return (
    <div className="flex flex-col gap-6">
      {error && <p className="rounded-xl bg-bad/10 p-4 text-sm text-bad">{error}</p>}
      {plans ? (
        <>
          <Segmented
            label="Premium"
            value={view}
            options={[
              { value: 'prices', label: 'Prices and limits' },
              { value: 'codes', label: 'Promo codes' },
              { value: 'members', label: 'Members' },
            ]}
            onChange={setView}
          />
          {view === 'prices' && (
            <>
              <PlansCard plans={plans} onChanged={load} />
              <LimitsCard />
            </>
          )}
          {view === 'codes' && <CouponsCard plans={plans} />}
          {view === 'members' && <PremiumCard />}
        </>
      ) : (
        !error && <div className="h-64 wait" />
      )}
    </div>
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
  if (!c.isActive) return { label: 'Paused', tone: 'bg-white/10 text-muted' };
  if (c.expiresAt && new Date(c.expiresAt).getTime() <= now) return { label: 'Expired', tone: 'bg-bad/10 text-bad' };
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { label: 'Scheduled', tone: 'bg-card text-fg' };
  if (c.maxRedemptions != null && c.redeemedCount + c.reservedCount >= c.maxRedemptions) return { label: 'Used up', tone: 'bg-warn/15 text-warn' };
  return { label: 'Live', tone: 'bg-ok/15 text-ok' };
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
        {error && <p className="text-sm text-bad">{error}</p>}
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
        {!coupons && !error && <div className="h-24 wait" />}
        {coupons?.length === 0 && !editing && <p className="rounded-2xl bg-card p-4 text-sm text-muted">No promo codes yet.</p>}
        <ul className="flex flex-col gap-2">
          {coupons?.map((c) => {
            const state = couponState(c);
            const used = c.redeemedCount + c.reservedCount;
            return (
              <li key={c.id} className="rounded-2xl border border-rule bg-card">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold tracking-wider text-white">{c.code}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${state.tone}`}>{state.label}</span>
                    </div>
                    <p className="text-xs text-muted">
                      {describe(c)} · {c.planCodes.map((p) => PLAN_LABELS[p]).join(', ')}
                      {c.newSubscribersOnly && ' · new subscribers'}
                      {c.expiresAt && ` · until ${formatDate(c.expiresAt)}`}
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted">
                    <p className="text-sm font-semibold text-white">
                      {used}
                      {c.maxRedemptions != null && <span className="text-muted"> / {c.maxRedemptions}</span>}
                    </p>
                    <p>{c.reservedCount > 0 ? `${c.reservedCount} pending` : `${c.perUserLimit}× per user`}</p>
                  </div>
                  <Toggle checked={c.isActive} onChange={(v) => void toggle(c, v)} label={`${c.code} active`} />
                  <div className="flex gap-1">
                    <button className="rounded-full p-2 text-muted hover:bg-white/10 hover:text-white" onClick={() => setEditing(c)} aria-label={`Edit ${c.code}`}>
                      <Pencil className="size-4" />
                    </button>
                    <button
                      className="rounded-full p-2 text-muted hover:bg-white/10 hover:text-white"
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
    <details className="group rounded-2xl border border-rule bg-card p-3 text-sm text-fg">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-fg">
        <ShieldCheck className="size-4" /> Abuse protection (always on)
        <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" />
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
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
  const [planCodes, setPlanCodes] = useState<PlanCode[]>(existing?.planCodes ?? PLAN_ORDER);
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
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-red bg-red/15 p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-white">{existing ? `Edit ${existing.code}` : 'New promo code'}</h3>
        <button type="button" onClick={onCancel} className="rounded-full p-1.5 text-muted hover:bg-white/10 hover:text-white" aria-label="Close">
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
          <div className="flex rounded-xl border border-rule bg-card p-1">
            {(['PERCENT', 'FLAT'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`flex-1 rounded-lg py-1.5 text-sm font-semibold transition ${type === t ? 'bg-white text-ink' : 'text-fg'}`}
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
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${on ? 'border-red bg-red/15 text-white' : 'border-rule text-muted hover:border-rule'}`}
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
        <label className="flex items-center gap-3 text-sm text-fg">
          <Toggle checked={newOnly} onChange={setNewOnly} label="New subscribers only" /> New subscribers only
        </label>
        <label className="flex items-center gap-3 text-sm text-fg">
          <Toggle checked={active} onChange={setActive} label="Active" /> Active
        </label>
      </div>

      {planCodes.length > 0 && v > 0 && (
        <div className="rounded-xl bg-card p-3 text-xs text-fg">
          <p className="mb-1.5 font-medium text-muted">Price with this code</p>
          <ul className="grid gap-1 sm:grid-cols-2">
            {plans
              .filter((p) => planCodes.includes(p.code))
              .map((p) => {
                const d = previewDiscount(type, v, capN, p.priceInr);
                return (
                  <li key={p.code}>
                    {p.label}: <s className="text-muted">{inr(p.priceInr)}</s> <span className="font-semibold text-white">{inr(p.priceInr - d)}</span>
                    <span className="text-ok"> (−{inr(d)})</span>
                  </li>
                );
              })}
          </ul>
        </div>
      )}

      {error && <p className="text-sm text-bad">{error}</p>}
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

  const tone = { REDEEMED: 'text-ok', RESERVED: 'text-fg', RELEASED: 'text-muted' } as const;

  return (
    <div className="border-t border-rule px-4 py-3">
      {error && <p className="text-sm text-bad">{error}</p>}
      {!rows && !error && <div className="h-10 wait" />}
      {rows?.length === 0 && <p className="text-xs text-muted">Not used yet.</p>}
      {rows && rows.length > 0 && (
        <table className="w-full text-left text-xs">
          <tbody className="divide-y divide-rule">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="py-1.5 pr-3 text-fg">{r.userEmail}</td>
                <td className="py-1.5 pr-3 text-muted">{PLAN_LABELS[r.planCode]}</td>
                <td className="py-1.5 pr-3 text-ok">−{inr(r.discountInr)}</td>
                <td className={`py-1.5 pr-3 font-medium capitalize ${tone[r.status]}`}>{r.status.toLowerCase()}</td>
                <td className="py-1.5 text-right text-muted">{formatDate(r.createdAt)}</td>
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
    ACTIVE: 'bg-ok/15 text-ok',
    CANCELLED: 'bg-warn/15 text-warn',
    PENDING: 'bg-card text-fg',
    EXPIRED: 'bg-white/10 text-muted',
  };

  return (
    <Card title="Members">
      <div className="flex flex-col gap-4">
        <form onSubmit={grant} className="flex flex-wrap items-end gap-3">
          <Field label="Grant Premium to (email)" hint="For support and testing. The user must have signed in once.">
            <input className={`${input} w-72`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" />
          </Field>
          <Field label="Plan">
            <select className={`${input} w-36`} value={planCode} onChange={(e) => setPlanCode(e.target.value as PlanCode)}>
              {PLAN_ORDER.map((p) => (
                <option key={p} value={p} className="bg-card">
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
        {msg && <p className={`text-sm ${msg.ok ? 'text-ok' : 'text-bad'}`}>{msg.text}</p>}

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

        {!subs && <div className="h-16 wait" />}
        {subs?.length === 0 && <p className="text-sm text-muted">No subscriptions found.</p>}
        {subs && subs.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="pb-2 font-medium">User</th>
                  <th className="pb-2 font-medium">Plan</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Until</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {subs.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3 text-fg">
                      {s.userEmail}
                      <span className="block text-xs text-muted">
                        {s.provider}
                        {s.couponCode && ` · ${s.couponCode}`}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-fg">{s.plan.label}</td>
                    <td className="py-2 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${statusTone[s.status]}`}>{s.status.toLowerCase()}</span>
                    </td>
                    <td className="py-2 pr-3 text-muted">{s.currentPeriodEnd ? formatDate(s.currentPeriodEnd) : '—'}</td>
                    <td className="py-2 text-right">
                      {(s.status === 'ACTIVE' || s.status === 'CANCELLED') &&
                        (confirmRevoke === s.id ? (
                          <span className="inline-flex gap-1">
                            <button className="rounded-full bg-bad px-3 py-1 text-xs font-semibold text-ink" onClick={() => void revoke(s)}>
                              Revoke now
                            </button>
                            <button className="rounded-full px-3 py-1 text-xs text-muted hover:bg-white/10" onClick={() => setConfirmRevoke(null)}>
                              Keep
                            </button>
                          </span>
                        ) : (
                          <button className="rounded-full px-3 py-1 text-xs text-muted hover:bg-white/10 hover:text-bad" onClick={() => setConfirmRevoke(s.id)}>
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
