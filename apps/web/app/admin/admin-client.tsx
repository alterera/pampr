'use client';

import type { AdminCompanion, AdminOverview } from '@pampr/contracts';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { AiSettingsAdmin } from '@/components/admin/ai-settings';
import { Clips } from '@/components/admin/clips';
import { PromoCodes } from '@/components/admin/codes';
import { CompanionPicker, Companions } from '@/components/admin/companions';
import { Costs } from '@/components/admin/costs';
import { HomePage } from '@/components/admin/home-page';
import { LiveRooms } from '@/components/admin/live-rooms';
import { MediaLibrary } from '@/components/admin/media-library';
import { Members } from '@/components/admin/members';
import { AdminNav } from '@/components/admin/nav';
import { Overview } from '@/components/admin/overview';
import { Packs } from '@/components/admin/packs';
import { hrefOf, SECTIONS, type Place, type Section } from '@/components/admin/place';
import { PlansAndLimits } from '@/components/admin/pricing';
import { Reports } from '@/components/admin/reports';
import { Series } from '@/components/admin/series';
import { TestChat } from '@/components/admin/test-chat';
import { errMsg, unsaved } from '@/components/admin/ui';
import { Modal } from '@/components/modal';
import { useApp } from '@/components/providers';
import { Button, ButtonLink, Empty, Notice, PageTitle } from '@/components/ui';

const PAGE: Record<Section, { title: string; sub: string }> = {
  overview: { title: 'Overview', sub: 'How Pampr is doing, and what needs you.' },
  companions: { title: 'Companions', sub: 'Who they are and how they talk.' },
  media: { title: 'Photos and videos', sub: 'What each companion sends in chat, and what everyone sees on their profile.' },
  test: { title: 'Test chat', sub: 'Talk to a companion the way people do, or compare two models.' },
  home: { title: 'Home page', sub: 'What people see first.' },
  series: { title: 'Series', sub: 'Stories in short episodes. Shown under Shorts.' },
  packs: { title: 'Private content', sub: 'Packs that Premium members open with tokens.' },
  clips: { title: 'Discover clips', sub: 'Short videos everyone can swipe through.' },
  live: { title: 'Live rooms', sub: 'A looping video with a public chat.' },
  costs: { title: 'Costs and profit', sub: 'What comes in, what AI costs, and what is left.' },
  plans: { title: 'Plans and limits', sub: 'What Premium and tokens cost, and what everyone gets.' },
  codes: { title: 'Promo codes', sub: 'Discounts on one purchase. A bigger discount includes less.' },
  members: { title: 'Members', sub: 'Who has Premium, and who had it.' },
  reports: { title: 'Reports', sub: 'What people flagged.' },
  ai: { title: 'AI models', sub: 'Which models write the replies and make the photos.' },
};

/** The admin panel. Where you are lives in the address, so refreshing, going back and sharing a link all work. */
export function Admin() {
  const { me, call } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const [companions, setCompanions] = useState<AdminCompanion[] | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Where they wanted to go while something wasn't saved. */
  const [leaving, setLeaving] = useState<string | null>(null);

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
  // The counts in the menu change with the work done on each page.
  useEffect(() => {
    if (!isAdmin) return;
    call<AdminOverview>('/admin/overview')
      .then(setOverview)
      .catch((e: unknown) => setError(errMsg(e)));
  }, [isAdmin, call, section]);

  function go(p: Place) {
    if (unsaved.current) setLeaving(hrefOf(p));
    else router.push(hrefOf(p), { scroll: p.section !== section || p.who !== who });
  }
  function onLeave(e: MouseEvent, href: string) {
    if (!unsaved.current || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    setLeaving(href);
  }

  if (!me) return null;
  if (!isAdmin)
    return (
      <Empty page title="Admins only" action={<ButtonLink href="/">Back to the app</ButtonLink>}>
        Add your email to ADMIN_EMAILS on the server before your first sign-in.
      </Empty>
    );

  const selected = companions?.find((c) => c.id === who) ?? null;
  const picksOne = section === 'media' || section === 'test';

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <a href="#main" className="sr-only z-[60] rounded-full bg-white px-5 py-3 font-medium text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <AdminNav section={section} todo={overview?.todo} onLeave={onLeave} />

      <main id="main" className="min-w-0 flex-1">
        <div key={`${section} ${who ?? ''}`} className="page-in mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pb-16 pt-6 sm:px-8 lg:px-12 lg:pt-12">
          {!(who && (section === 'companions' || section === 'series' || section === 'packs')) && <PageTitle sub={PAGE[section].sub}>{PAGE[section].title}</PageTitle>}
          {error && <Notice>{error}</Notice>}
          {section === 'overview' && <Overview data={overview} companions={companions} go={go} />}
          {section === 'companions' && <Companions companions={companions} who={who} view={view} go={go} reload={load} />}
          {picksOne && <CompanionPicker companions={companions} value={selected?.id} onPick={(id) => go({ section, who: id })} photos={section === 'media'} />}
          {picksOne && companions && !selected && <Empty title="Who?">Pick a companion above.</Empty>}
          {section === 'media' && selected && <MediaLibrary companion={selected} onChanged={load} />}
          {section === 'test' && selected && <TestChat companion={selected} compare />}
          {section === 'home' && <HomePage companions={companions} reload={load} />}
          {section === 'series' && <Series companions={companions} who={who} go={go} />}
          {section === 'packs' && <Packs companions={companions} who={who} go={go} />}
          {section === 'clips' && <Clips companions={companions} />}
          {section === 'live' && <LiveRooms companions={companions} />}
          {section === 'costs' && <Costs view={view} onView={(v) => go({ section, view: v })} />}
          {section === 'plans' && <PlansAndLimits />}
          {section === 'codes' && <PromoCodes />}
          {section === 'members' && <Members />}
          {section === 'reports' && <Reports />}
          {section === 'ai' && <AiSettingsAdmin />}
        </div>
      </main>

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
                  router.push(leaving);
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
