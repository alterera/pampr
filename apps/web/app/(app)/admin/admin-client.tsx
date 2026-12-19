'use client';

import type { AdminCompanion, AdminOverview } from '@pampr/contracts';
import { CalendarDays, Cpu, Flag, Images, LayoutDashboard, Users, Wallet, type LucideIcon } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AiSettingsAdmin } from '@/components/admin/ai-settings';
import { BillingAdmin } from '@/components/admin/billing-admin';
import { CompanionPicker, Companions } from '@/components/admin/companions';
import { MediaLibrary } from '@/components/admin/media-library';
import { Overview } from '@/components/admin/overview';
import { SECTIONS, type Place, type Section } from '@/components/admin/place';
import { Calendar } from '@/components/admin/posts';
import { Reports } from '@/components/admin/reports';
import { errMsg, unsaved } from '@/components/admin/ui';
import { Modal } from '@/components/modal';
import { useApp } from '@/components/providers';
import { Button, Empty, Notice, PageTitle } from '@/components/ui';

const NAV: Record<Section, { label: string; hint: string; icon: LucideIcon; count?: (t: AdminOverview['todo']) => number }> = {
  overview: { label: 'Overview', hint: 'How Pampr is doing, and what needs you.', icon: LayoutDashboard },
  companions: { label: 'Companions', hint: 'Who they are, how they talk, and what they post.', icon: Users },
  media: { label: 'Chat media', hint: 'The photos and videos each companion can send in chat.', icon: Images, count: (t) => t.mediaDrafts },
  calendar: { label: 'Calendar', hint: 'A week of posts from everyone. Draft it, read it, approve it.', icon: CalendarDays, count: (t) => t.postsToApprove },
  reports: { label: 'Reports', hint: 'What people flagged.', icon: Flag, count: (t) => t.reports },
  ai: { label: 'AI models', hint: 'Which models write the replies and make the photos.', icon: Cpu },
  billing: { label: 'Premium', hint: 'Prices, free limits, promo codes and members.', icon: Wallet },
};

/** The admin panel. Where you are lives in the address, so refreshing, going back and sharing a link all work. */
export function Admin() {
  const { me, call } = useApp();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [companions, setCompanions] = useState<AdminCompanion[] | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Place | null>(null);

  const section = SECTIONS.find((s) => s === params.get('s')) ?? 'overview';
  const who = params.get('c') ?? undefined;
  const view = params.get('v') ?? undefined;
  const isAdmin = me?.role === 'ADMIN';

  const load = useCallback(
    () =>
      call<AdminCompanion[]>('/admin/companions')
        .then(setCompanions)
        .catch((e: unknown) => setError(errMsg(e))),
    [call],
  );
  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);
  // The counts next to the sections change with the work done in them.
  useEffect(() => {
    if (!isAdmin) return;
    call<AdminOverview>('/admin/overview')
      .then(setOverview)
      .catch((e: unknown) => setError(errMsg(e)));
  }, [isAdmin, call, section]);

  function open(p: Place) {
    const q = new URLSearchParams({ s: p.section });
    if (p.who) q.set('c', p.who);
    if (p.view) q.set('v', p.view);
    router.push(`${path}?${q}`, { scroll: p.section !== section || p.who !== who });
  }
  const go = (p: Place) => (unsaved.current ? setLeaving(p) : open(p));

  if (!me) return null;
  if (!isAdmin)
    return (
      <Empty page title="Admins only">
        Add your email to ADMIN_EMAILS on the server before your first sign-in.
      </Empty>
    );

  const selected = companions?.find((c) => c.id === who) ?? null;
  const inCompanion = section === 'companions' && !!who;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 sm:px-8 lg:flex-row lg:gap-10 lg:pt-10">
      <nav aria-label="Admin sections" className="sticky top-0 z-20 -mx-4 bg-ink px-4 py-3 sm:-mx-8 sm:px-8 lg:top-10 lg:mx-0 lg:h-fit lg:w-52 lg:shrink-0 lg:p-0">
        <ul className="no-scrollbar relative flex gap-1 overflow-x-auto lg:flex-col">
          {SECTIONS.map((s) => {
            const { label, icon: Icon, count } = NAV[s];
            const on = s === section;
            const n = overview && count ? count(overview.todo) : 0;
            return (
              <li key={s} className="shrink-0">
                <button
                  type="button"
                  aria-current={on ? 'page' : undefined}
                  onClick={() => go({ section: s })}
                  className={`relative flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-full px-4 text-[0.9375rem] font-medium transition-colors ${on ? 'bg-white text-ink' : 'text-muted hover:bg-card hover:text-fg'}`}
                >
                  <Icon className="size-[1.125rem] shrink-0" aria-hidden />
                  {label}
                  {n > 0 && (
                    <span className={`ml-auto rounded-full px-2 text-[0.8125rem] tabular-nums ${on ? 'bg-ink/10' : 'bg-red text-white'}`}>
                      {n > 99 ? '99+' : n}
                      <span className="sr-only"> waiting</span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col gap-6">
        {!inCompanion && <PageTitle sub={NAV[section].hint}>{NAV[section].label}</PageTitle>}
        {error && <Notice>{error}</Notice>}
        {section === 'overview' && <Overview data={overview} companions={companions} go={go} />}
        {section === 'companions' && <Companions companions={companions} who={who} view={view} go={go} reload={load} />}
        {section === 'media' && (
          <>
            <CompanionPicker companions={companions} value={selected?.id} onPick={(id) => go({ section: 'media', who: id })} />
            {selected ? <MediaLibrary key={selected.id} companion={selected} onChanged={load} /> : companions && <Empty title="Whose photos?">Pick a companion to see what they can send.</Empty>}
          </>
        )}
        {section === 'calendar' && companions && <Calendar companions={companions} />}
        {section === 'reports' && <Reports />}
        {section === 'ai' && <AiSettingsAdmin />}
        {section === 'billing' && <BillingAdmin />}
      </div>

      {leaving && (
        <Modal title="Leave without saving?" onClose={() => setLeaving(null)}>
          <div className="flex flex-col gap-5">
            <h2 className="title-sm pr-12">Leave without saving?</h2>
            <p>Your changes on this page will be lost.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setLeaving(null)}>Keep editing</Button>
              <Button
                variant="plain"
                onClick={() => {
                  setLeaving(null);
                  open(leaving);
                }}
              >
                Leave
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
