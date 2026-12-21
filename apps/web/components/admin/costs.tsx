'use client';

import type { AdminCosts, CostSettings } from '@pampr/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/providers';
import { Notice, Segmented } from '@/components/ui';
import { inr } from '@/lib/plans';
import { MoneyChart } from './money-chart';
import { Card, DataTable, errMsg, Field, input, SaveBar, Stat } from './ui';

/** Small amounts matter here: a message costs a few paise. */
const money = (n: number) => {
  const digits = n !== 0 && Math.abs(n) < 10 ? 2 : 0;
  return `${n < 0 ? '−' : ''}₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};

const VIEWS = [
  { value: 'profit', label: 'Profit' },
  { value: 'details', label: 'Where it goes' },
  { value: 'budgets', label: 'Budgets' },
] as const;
const RANGES = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
] as const;

const KIND: Record<AdminCosts['kinds'][number]['kind'], string> = {
  REPLY: 'Chat replies',
  MEMORY: 'Memory',
  FIRST_MESSAGE: 'Writing first',
  IMAGE: 'New photos',
  VIDEO: 'New videos',
  CAPTION: 'Captions',
  TEST: 'Test chat',
  LIVE: 'Answers',
};
const PAYER = { PREMIUM: 'Premium', FREE: 'free users', ADMIN: 'admin', LIVE: 'live rooms' };

/** Admin → Costs and profit: what comes in, what AI costs, and the budgets that keep one below the other. */
export function Costs({ view, onView }: { view?: string; onView: (v: string) => void }) {
  const { call } = useApp();
  const [days, setDays] = useState<(typeof RANGES)[number]['value']>('30');
  const [data, setData] = useState<AdminCosts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = VIEWS.find((v) => v.value === view)?.value ?? 'profit';

  const load = useCallback(
    () =>
      call<AdminCosts>(`/admin/costs?days=${days}`)
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((e: unknown) => setError(errMsg(e))),
    [call, days],
  );
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Costs" value={current} options={VIEWS} onChange={onView} />
        {current !== 'budgets' && <Segmented label="Period" value={days} options={RANGES} onChange={setDays} />}
      </div>
      {error && <Notice>{error}</Notice>}
      {!data ? (
        !error && <div className="wait h-96" />
      ) : (
        <div key={current} className="page-in flex flex-col gap-8">
          {current === 'profit' && <Profit d={data} />}
          {current === 'details' && <Details d={data} />}
          {current === 'budgets' && <Budgets d={data} reload={load} />}
        </div>
      )}
    </>
  );
}

function Profit({ d }: { d: AdminCosts }) {
  const { total } = d;
  return (
    <>
      <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Profit" value={money(total.profitInr)} note="Before server and other costs" />
        <Stat label="Received" value={money(total.receivedInr)} note={`${money(total.paidInr)} from ${total.sales} ${total.sales === 1 ? 'sale' : 'sales'}, less tax and fees`} />
        <Stat label="AI cost" value={money(total.costInr)} note="Every reply, photo and test" />
        <Stat
          label="One message"
          value={d.messageCostInr === null ? '–' : `₹${d.messageCostInr.toFixed(3)}`}
          note={d.messageCostInr === null ? 'Shown after 50 messages in a week' : 'With memory, last 7 days'}
        />
      </dl>
      <FreeToday {...d.freeToday} />
      <Card title="Received and AI cost">
        <MoneyChart days={d.days} />
      </Card>
    </>
  );
}

/** How much of today's shared budget the free users have used. */
function FreeToday({ spentInr, budgetInr }: AdminCosts['freeToday']) {
  const share = budgetInr ? Math.min(1, spentInr / budgetInr) : 1;
  const state =
    share >= 1
      ? { text: 'Used up. Free chat opens again at midnight, India time.', bar: 'bg-bad' }
      : share >= 0.8
        ? { text: 'Almost used up. Free chat stops for the day when it’s gone.', bar: 'bg-warn' }
        : { text: 'Free chat stops for the day if this fills up.', bar: 'bg-ok' };
  return (
    <section aria-label="Free users today" className="flex flex-col gap-2">
      <p className="flex flex-wrap justify-between gap-x-4">
        <span className="font-medium text-fg">Free users today</span>
        <span className="tabular-nums">
          {money(spentInr)} of {money(budgetInr)}
        </span>
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-white/12">
        <div className={`h-full rounded-full transition-[width] duration-200 ${state.bar}`} style={{ width: `${share * 100}%` }} />
      </div>
      <p className="text-sm">{state.text}</p>
    </section>
  );
}

function Details({ d }: { d: AdminCosts }) {
  return (
    <>
      <Card title="By type">
        {d.kinds.length ? (
          <DataTable head={['What', 'Times', 'AI cost']} rows={d.kinds.map((k) => [`${KIND[k.kind]}, ${PAYER[k.paidBy]}`, k.count.toLocaleString('en-IN'), money(k.costInr)])} />
        ) : (
          <p>Nothing in this period.</p>
        )}
      </Card>
      <Card title="One purchase of each plan" hint="“All messages” is what someone costs who uses every message in the plan.">
        <DataTable
          head={['Plan', 'Price', 'Received', 'All messages', 'AI budget', 'You keep at least']}
          rows={d.plans.map((p) => [p.label, inr(p.priceInr), money(p.receivedInr), money(p.allMessagesInr), money(p.aiBudgetInr), money(p.receivedInr - p.aiBudgetInr)])}
        />
      </Card>
      <Card title="Who costs the most">
        {d.users.length ? <DataTable head={['Person', 'Received', 'AI cost']} rows={d.users.map((u) => [u.email, money(u.receivedInr), money(u.costInr)])} /> : <p>Nobody in this period.</p>}
      </Card>
    </>
  );
}

const ASSUMED: { key: Exclude<keyof CostSettings, 'freeDailyBudgetInr' | 'liveDailyBudgetInr'>; label: string; hint: string }[] = [
  { key: 'usdInr', label: 'Rupees for a dollar', hint: 'The AI is billed in dollars.' },
  { key: 'messageCostInr', label: 'One message (₹)', hint: 'Checks that each plan and promo code covers its messages.' },
  { key: 'gstPct', label: 'GST (%)', hint: 'Included in your prices.' },
  { key: 'feePct', label: 'Payment fee (%)', hint: 'What Cashfree takes, before GST.' },
];

const toForm = (d: AdminCosts) => ({
  settings: Object.fromEntries(Object.entries(d.settings).map(([k, v]) => [k, String(v)])) as Record<keyof CostSettings, string>,
  plans: Object.fromEntries(d.plans.map((p) => [p.code, String(p.aiBudgetInr)])) as Record<string, string>,
});

function Budgets({ d, reload }: { d: AdminCosts; reload: () => Promise<void> }) {
  const { call, toast } = useApp();
  const [v, setV] = useState(() => toForm(d));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(v) !== JSON.stringify(toForm(d));

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const savePlans = async (changed: (next: number, now: number) => boolean) => {
      for (const p of d.plans) {
        const aiBudgetInr = Number(v.plans[p.code]);
        if (changed(aiBudgetInr, p.aiBudgetInr)) await call(`/admin/plans/${p.code}`, { method: 'PATCH', body: { aiBudgetInr } });
      }
    };
    try {
      // Tax and fees are checked against the budgets, so lower ones go first and higher ones last.
      await savePlans((next, now) => next < now);
      await call('/admin/costs/settings', { method: 'PATCH', body: Object.fromEntries(Object.entries(v.settings).map(([k, x]) => [k, Number(x)])) });
      await savePlans((next, now) => next > now);
      toast('Saved.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      await reload();
      setBusy(false);
    }
  }
  const setting = (key: keyof CostSettings, label: string, hint: string) => (
    <Field key={key} label={label} hint={hint}>
      <input className={input} type="number" step="any" min={0} required value={v.settings[key]} onChange={(e) => setV({ ...v, settings: { ...v.settings, [key]: e.target.value } })} />
    </Field>
  );

  return (
    <form onSubmit={save} className="flex max-w-3xl flex-col gap-8">
      <Card title="For one purchase" hint="The most AI it may use. After that, the person gets the free number of messages until their time ends. Changes apply to new purchases.">
        <div className="grid gap-5 sm:grid-cols-3">
          {d.plans.map((p) => (
            <Field key={p.code} label={`${p.label} (₹)`} hint={`You receive ${money(p.receivedInr)} of ${inr(p.priceInr)}.`}>
              <input className={input} type="number" step="any" min={0} required value={v.plans[p.code]} onChange={(e) => setV({ ...v, plans: { ...v.plans, [p.code]: e.target.value } })} />
            </Field>
          ))}
        </div>
      </Card>
      <Card title="For all free users together">
        <div className="sm:max-w-xs">{setting('freeDailyBudgetInr', 'A day (₹)', 'When it’s used up, free chat waits until midnight.')}</div>
      </Card>
      <Card title="For all live rooms together" hint="What the characters may spend on answering in rooms. When it’s used up, people can still write to each other.">
        <div className="sm:max-w-xs">{setting('liveDailyBudgetInr', 'A day (₹)', 'It starts again at midnight, India time.')}</div>
      </Card>
      <Card title="What the numbers assume">
        <div className="grid gap-5 sm:grid-cols-2">{ASSUMED.map((a) => setting(a.key, a.label, a.hint))}</div>
      </Card>
      <SaveBar dirty={dirty} busy={busy} error={error} onReset={() => setV(toForm(d))} />
    </form>
  );
}
