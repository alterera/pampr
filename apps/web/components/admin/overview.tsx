import type { AdminCompanion, AdminOverview } from '@pampr/contracts';
import { ChevronRight } from 'lucide-react';
import { Avatar, Notice } from '@/components/ui';
import { inr } from '@/lib/plans';
import type { Place } from './place';
import { Badge, Card, Stat } from './ui';

const n = (v: number) => v.toLocaleString('en-IN');

/** First admin page: the few numbers that matter, what is waiting, and which companions aren't ready. */
export function Overview({ data, companions, go }: { data: AdminOverview | null; companions: AdminCompanion[] | null; go: (p: Place) => void }) {
  if (!data || !companions) return <div className="wait h-96" />;
  const { users, messages, premium, todo, freeBudget } = data;
  const share = users.total ? Math.round((premium.payingUsers / users.total) * 1000) / 10 : 0;
  const tasks: { count: number; text: string; to: Place }[] = [
    { count: todo.reports, text: todo.reports === 1 ? 'report to look at' : 'reports to look at', to: { section: 'reports' } },
    { count: todo.postsToApprove, text: todo.postsToApprove === 1 ? 'post waiting for approval' : 'posts waiting for approval', to: { section: 'calendar' } },
    { count: todo.mediaDrafts, text: todo.mediaDrafts === 1 ? 'photo or video still a draft' : 'photos and videos still drafts', to: { section: 'media' } },
  ];
  const open = tasks.filter((t) => t.count > 0);
  const row = 'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover:bg-card';

  return (
    <>
      {freeBudget.spentInr >= freeBudget.budgetInr * 0.8 && (
        <Notice tone="warn">
          Free users have used {inr(Math.round(freeBudget.spentInr))} of today’s {inr(freeBudget.budgetInr)} AI budget.{' '}
          {freeBudget.spentInr >= freeBudget.budgetInr ? 'Free chat waits until midnight.' : 'Free chat stops for the day when it’s gone.'}{' '}
          <button type="button" onClick={() => go({ section: 'costs', view: 'budgets' })} className="inline-link cursor-pointer">
            Change it
          </button>
        </Notice>
      )}
      <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Active this week" value={n(users.active7d)} note={`${n(users.total)} people in all, ${n(users.new7d)} new this week`} />
        <Stat label="Messages today" value={n(messages.today)} note={`${n(messages.last7d)} in the last 7 days`} />
        <Stat label="Premium now" value={n(premium.active)} note={`${share}% of everyone has ever paid`} />
        <Stat label="Sales, 30 days" value={inr(premium.revenue30dInr)} note={`${n(premium.sales30d)} ${premium.sales30d === 1 ? 'purchase' : 'purchases'}`} />
      </dl>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[2fr_3fr]">
        <Card title="Waiting for you">
          {open.length === 0 ? (
            <p>Nothing. You’re up to date.</p>
          ) : (
            <ul className="-mx-3 flex flex-col">
              {open.map((t) => (
                <li key={t.text}>
                  <button type="button" onClick={() => go(t.to)} className={row}>
                    <span className="min-w-8 text-lg font-medium tabular-nums text-fg">{t.count}</span>
                    <span className="flex-1">{t.text}</span>
                    <ChevronRight className="size-5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Are they ready?" hint="A companion needs a personality to sound like themselves, and live photos to send any in chat.">
          <ul className="-mx-3 flex flex-col">
            {companions.map((c) => {
              const photos = c._count?.media ?? 0;
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => go(c.persona && !photos ? { section: 'media', who: c.id } : { section: 'companions', who: c.id })} className={row}>
                    <Avatar src={c.profilePhotoUrl} name={c.name} />
                    <span className="min-w-0 flex-1 truncate font-medium text-fg">{c.name}</span>
                    <span className="flex flex-wrap justify-end gap-1.5">
                      {!c.isActive && <Badge>Hidden</Badge>}
                      {c.persona ? <Badge tone="ok">Personality</Badge> : <Badge tone="warn">Plain prompt</Badge>}
                      <Badge tone={photos ? 'ok' : 'warn'}>{photos ? `${photos} live` : 'No photos'}</Badge>
                    </span>
                    <ChevronRight className="size-5 shrink-0" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
