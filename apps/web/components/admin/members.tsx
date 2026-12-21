'use client';

import type { AdminSubscription, PlanCode, SubscriptionStatus } from '@pampr/contracts';
import { Coins, Crown, Search } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/modal';
import { useApp } from '@/components/providers';
import { Button, Empty, Notice, Segmented } from '@/components/ui';
import { count, formatDate, inr, PLAN_LABELS, PLAN_ORDER } from '@/lib/plans';
import { FormDialog } from './product-ui';
import { Badge, ConfirmButton, errMsg, Field, ghost, input } from './ui';

const STATUS: Record<SubscriptionStatus, { label: string; tone: 'ok' | 'warn' | 'plain' }> = {
  ACTIVE: { label: 'Active', tone: 'ok' },
  CANCELLED: { label: 'Cancelled', tone: 'warn' },
  PENDING: { label: 'Not paid', tone: 'warn' },
  EXPIRED: { label: 'Ended', tone: 'plain' },
};

/** Admin → Members: who has or had Premium. */
export function Members() {
  const { call, me, refreshMe } = useApp();
  const [subs, setSubs] = useState<AdminSubscription[] | null>(null);
  const [query, setQuery] = useState('');
  const [giving, setGiving] = useState(false);
  const [tokensFor, setTokensFor] = useState<AdminSubscription | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (q = '') =>
      call<AdminSubscription[]>(`/admin/subscriptions${q ? `?email=${encodeURIComponent(q)}` : ''}`)
        .then((s) => {
          setSubs(s);
          setError(null);
        })
        .catch((e: unknown) => setError(errMsg(e))),
    [call],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function changed(email: string) {
    await load(query.trim());
    if (email === me?.email) await refreshMe();
  }
  async function end(s: AdminSubscription) {
    try {
      await call(`/admin/subscriptions/${s.id}/revoke`, { method: 'POST' });
      await changed(s.userEmail);
    } catch (err) {
      setError(errMsg(err));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            void load(query.trim());
          }}
          className="flex min-w-0 flex-1 gap-2 sm:max-w-md"
        >
          <input className={input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by email" aria-label="Search by email" />
          <button className={ghost}>
            <Search className="size-4" aria-hidden /> Search
          </button>
        </form>
        <Button onClick={() => setGiving(true)}>
          <Crown className="size-4" aria-hidden /> Give Premium
        </Button>
      </div>
      {error && <Notice>{error}</Notice>}
      {!subs && !error && <div className="wait h-64" />}
      {subs?.length === 0 && <Empty title="Nobody here">{query ? 'No purchase matches that email.' : 'People show up here when they buy Premium.'}</Empty>}
      <ul className="flex flex-col divide-y divide-rule">
        {subs?.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-4">
            <div className="min-w-56 flex-1">
              <p className="break-all font-medium text-fg">{s.userEmail}</p>
              <p className="text-sm">
                {s.plan.label}, {s.provider === 'manual' ? 'given by an admin' : `${inr(s.firstChargeInr)}${s.couponCode ? ` with ${s.couponCode}` : ''}`}
                {s.currentPeriodEnd && `, until ${formatDate(s.currentPeriodEnd)}`}. Has {count(s.userTokens, 'token')}.
              </p>
            </div>
            <Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Badge>
            <button type="button" className={ghost} onClick={() => setTokensFor(s)} aria-label={`Tokens of ${s.userEmail}`}>
              <Coins className="size-4" aria-hidden /> Tokens
            </button>
            {(s.status === 'ACTIVE' || s.status === 'CANCELLED') && (
              <ConfirmButton label={`End Premium for ${s.userEmail}`} ask="End it now?" confirm="End Premium" onConfirm={() => void end(s)}>
                End
              </ConfirmButton>
            )}
          </li>
        ))}
      </ul>
      {tokensFor && <Tokens member={tokensFor} onClose={() => setTokensFor(null)} onSaved={() => changed(tokensFor.userEmail)} />}
      {giving && (
        <GivePremium
          onClose={() => setGiving(false)}
          onGiven={async (email) => {
            setGiving(false);
            await changed(email);
          }}
        />
      )}
    </>
  );
}

/** Gives tokens, or takes some back. It ends up in the member's own list with the reason. */
function Tokens({ member, onClose, onSaved }: { member: AdminSubscription; onClose: () => void; onSaved: () => Promise<void> }) {
  const { call, toast } = useApp();
  const [taking, setTaking] = useState(false);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const n = Number(amount);

  async function save() {
    await call('/admin/tokens', { body: { email: member.userEmail, amount: taking ? -n : n, note } });
    toast(`${member.userEmail}: ${taking ? 'took' : 'gave'} ${count(n, 'token')}.`);
    await onSaved();
  }
  return (
    <FormDialog title="Tokens" onClose={onClose} onSave={save} save={taking ? 'Take tokens' : 'Give tokens'} ready={Number.isInteger(n) && n > 0}>
      <p>
        <span className="break-all text-fg">{member.userEmail}</span> has {count(member.userTokens, 'token')}.
      </p>
      <Segmented
        label="Give or take"
        value={taking ? 'take' : 'give'}
        options={[
          { value: 'give', label: 'Give' },
          { value: 'take', label: 'Take back' },
        ]}
        onChange={(v) => setTaking(v === 'take')}
      />
      <Field label="How many">
        <input className={input} type="number" min={1} max={taking ? member.userTokens : undefined} required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label="Why" hint="They can read this in their token history.">
        <input className={input} required maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Refund for a pack that didn’t open" />
      </Field>
    </FormDialog>
  );
}

function GivePremium({ onClose, onGiven }: { onClose: () => void; onGiven: (email: string) => Promise<void> }) {
  const { call, me, toast } = useApp();
  const [email, setEmail] = useState('');
  const [planCode, setPlanCode] = useState<PlanCode>('m1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function give(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const to = email.trim().toLowerCase();
      await call('/admin/subscriptions/grant', { body: { email: to, planCode } });
      toast(`${to} has Premium for ${PLAN_LABELS[planCode]}.`);
      await onGiven(to);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Give Premium" onClose={onClose}>
      <form onSubmit={give} className="flex flex-col gap-5">
        <header className="flex flex-col gap-1 pr-12">
          <h2 className="title-sm">Give Premium</h2>
          <p>For support and testing. Nobody pays. It uses the AI budget of the plan and adds its tokens.</p>
        </header>
        <Field label="Email" hint="They must have signed in once.">
          <input className={input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
        </Field>
        {me?.email && email !== me.email && (
          <button type="button" className="inline-link -mt-3 w-fit cursor-pointer text-[0.9375rem]" onClick={() => setEmail(me.email)}>
            Use my email
          </button>
        )}
        <Segmented label="How long" value={planCode} options={PLAN_ORDER.map((p) => ({ value: p, label: PLAN_LABELS[p] }))} onChange={setPlanCode} />
        {error && <Notice>{error}</Notice>}
        <Button type="submit" busy={busy}>
          Give Premium
        </Button>
      </form>
    </Modal>
  );
}
