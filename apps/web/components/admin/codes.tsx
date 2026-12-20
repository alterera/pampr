'use client';

import { Check, ChevronDown, Dices, Pencil, Plus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/modal';
import { useApp } from '@/components/providers';
import { formatDate, inr, PLAN_LABELS, PLAN_ORDER } from '@/lib/plans';
import type { AdminCoupon, CouponRedemption, CouponType, PlanCode, SubscriptionPlan } from '@pampr/contracts';
import { Button, Empty, Notice, Segmented, Toggle } from '@/components/ui';
import { usePlans } from './pricing';
import { Badge, DataTable, errMsg, Field, fromLocalInput, ghost, input, toLocalInput } from './ui';

/** Mirrors the server's maths for the live preview (the server stays the source of truth). */
function previewDiscount(type: CouponType, value: number, cap: number | null, price: number) {
  let d = type === 'PERCENT' ? Math.floor((price * value) / 100) : value;
  if (type === 'PERCENT' && cap) d = Math.min(d, cap);
  return Math.max(0, Math.min(d, price - 1));
}

const describe = (c: Pick<AdminCoupon, 'type' | 'value' | 'maxDiscountInr'>) =>
  c.type === 'PERCENT' ? `${c.value}% off${c.maxDiscountInr ? ` (max ${inr(c.maxDiscountInr)})` : ''}` : `${inr(c.value)} off`;

function couponState(c: AdminCoupon): { label: string; tone: 'ok' | 'warn' | 'plain' } {
  const now = Date.now();
  if (!c.isActive) return { label: 'Paused', tone: 'plain' };
  if (c.expiresAt && new Date(c.expiresAt).getTime() <= now) return { label: 'Expired', tone: 'plain' };
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { label: 'Scheduled', tone: 'plain' };
  if (c.maxRedemptions != null && c.redeemedCount + c.reservedCount >= c.maxRedemptions) return { label: 'Used up', tone: 'warn' };
  return { label: 'Live', tone: 'ok' };
}

/** Admin → Promo codes. */
export function PromoCodes() {
  const { call } = useApp();
  const { plans, error: plansError } = usePlans();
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

  const problem = error ?? plansError;
  return (
    <>
      <Button className="w-fit" disabled={!plans} onClick={() => setEditing('new')}>
        <Plus className="size-4" aria-hidden /> New code
      </Button>
      {problem && <Notice>{problem}</Notice>}
      {!coupons && !problem && <div className="wait h-64" />}
      {coupons?.length === 0 && <Empty title="No codes yet">Make one to give people a discount on a purchase.</Empty>}
      <ul className="flex flex-col divide-y divide-rule empty:hidden">
        {coupons?.map((c) => {
          const state = couponState(c);
          const open = openRedemptions === c.id;
          return (
            <li key={c.id} className="py-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-56 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium tracking-wide text-fg">
                    {c.code} <Badge tone={state.tone}>{state.label}</Badge>
                  </p>
                  <p className="text-sm">
                    {describe(c)} on {c.planCodes.map((p) => PLAN_LABELS[p]).join(', ')}
                    {c.newSubscribersOnly && '. First purchase only'}
                    {c.expiresAt && `. Until ${formatDate(c.expiresAt)}`}
                  </p>
                </div>
                <button type="button" className={ghost} aria-expanded={open} onClick={() => setOpenRedemptions(open ? null : c.id)}>
                  Used {c.redeemedCount + c.reservedCount}
                  {c.maxRedemptions != null && ` of ${c.maxRedemptions}`}
                  <ChevronDown className={`size-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                <button type="button" className="icon-btn text-muted" disabled={!plans} onClick={() => setEditing(c)} aria-label={`Edit ${c.code}`} title="Edit">
                  <Pencil className="size-5" aria-hidden />
                </button>
                <Toggle checked={c.isActive} onChange={(v) => void toggle(c, v)} label={`${c.code} active`} />
              </div>
              {open && <Redemptions couponId={c.id} />}
            </li>
          );
        })}
      </ul>
      <Rules />
      {editing && plans && (
        <Modal wide title={editing === 'new' ? 'New promo code' : `Edit ${editing.code}`} onClose={() => setEditing(null)}>
          <CouponForm
            existing={editing === 'new' ? undefined : editing}
            plans={plans}
            onCancel={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await load();
            }}
          />
        </Modal>
      )}
    </>
  );
}

function Rules() {
  return (
    <details>
      <summary className="inline-link w-fit cursor-pointer">How codes are protected</summary>
      <ul className="mt-4 flex max-w-prose list-disc flex-col gap-1.5 pl-5 text-[0.9375rem]">
        <li>A code discounts one purchase. The price never goes below ₹1.</li>
        <li>A discount lowers the AI budget by the same share, so no code can lose money. People see what’s included before they pay.</li>
        <li>An unpaid checkout holds its use for 15 minutes.</li>
        <li>The total can’t be passed, even when many people pay at once.</li>
        <li>After 10 wrong codes in 10 minutes, someone has to wait.</li>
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
    <form onSubmit={submit} className="flex flex-col gap-5">
      <h2 className="title-sm pr-12">{existing ? `Edit ${existing.code}` : 'New promo code'}</h2>

      <div className="grid gap-5 sm:grid-cols-2">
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
        <Field label="What it’s for" hint="People see this next to the code.">
          <input className={input} value={description} maxLength={120} onChange={(e) => setDescription(e.target.value)} placeholder="Diwali launch offer" />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-[0.9375rem] font-medium text-fg">Discount in</span>
          <Segmented
            label="Discount in"
            value={type}
            options={[
              { value: 'PERCENT', label: 'Percent' },
              { value: 'FLAT', label: 'Rupees' },
            ]}
            onChange={setType}
          />
        </div>
        <Field label={type === 'PERCENT' ? 'Percent off' : 'Rupees off'}>
          <input className={input} type="number" min={1} max={type === 'PERCENT' ? 100 : undefined} required value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="Max discount (₹)" hint={type === 'PERCENT' ? 'Optional cap.' : 'Percent codes only.'}>
          <input className={input} type="number" min={1} value={cap} disabled={type !== 'PERCENT'} onChange={(e) => setCap(e.target.value)} placeholder="No cap" />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-[0.9375rem] font-medium text-fg">Works on</legend>
        <div className="flex flex-wrap gap-2">
          {PLAN_ORDER.map((p) => {
            const on = planCodes.includes(p);
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                onClick={() => togglePlan(p)}
                className={`btn ${on ? 'bg-white text-ink' : 'border border-rule text-fg'}`}
              >
                {on && <Check className="size-4" aria-hidden />} {PLAN_LABELS[p]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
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
        <label className="flex items-center gap-3 text-fg">
          <Toggle checked={newOnly} onChange={setNewOnly} label="New subscribers only" /> New subscribers only
        </label>
        <label className="flex items-center gap-3 text-fg">
          <Toggle checked={active} onChange={setActive} label="Active" /> Active
        </label>
      </div>

      {planCodes.length > 0 && v > 0 && (
        <div>
          <p className="mb-1.5 text-[0.9375rem] font-medium text-fg">Price with this code</p>
          <ul className="grid gap-1 sm:grid-cols-3">
            {plans
              .filter((p) => planCodes.includes(p.code))
              .map((p) => {
                const d = previewDiscount(type, v, capN, p.priceInr);
                return (
                  <li key={p.code}>
                    {p.label}: <s className="text-muted">{inr(p.priceInr)}</s> <span className="font-medium text-fg">{inr(p.priceInr - d)}</span>
                  </li>
                );
              })}
          </ul>
        </div>
      )}

      {error && <Notice>{error}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" busy={saving} disabled={planCodes.length === 0 || (!existing && code.length < 4)}>
          {existing ? 'Save changes' : 'Create code'}
        </Button>
        <Button variant="plain" onClick={onCancel}>
          Cancel
        </Button>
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

  const STATE = { REDEEMED: 'Paid', RESERVED: 'Paying now', RELEASED: 'Not paid' };

  return (
    <div className="page-in pt-4">
      {error && <Notice>{error}</Notice>}
      {!rows && !error && <div className="wait h-12" />}
      {rows?.length === 0 && <p>Not used yet.</p>}
      {rows && rows.length > 0 && (
        <DataTable head={['Person', 'Plan', 'Discount', 'State', 'When']} rows={rows.map((r) => [r.userEmail, PLAN_LABELS[r.planCode], inr(r.discountInr), STATE[r.status], formatDate(r.createdAt)])} />
      )}
    </div>
  );
}
