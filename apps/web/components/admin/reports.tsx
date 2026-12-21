'use client';

import type { AdminReport } from '@pampr/contracts';
import { useEffect, useState } from 'react';
import { useApp } from '@/components/providers';
import { Empty, Notice } from '@/components/ui';
import { formatDate } from '@/lib/plans';
import { errMsg, ghost } from './ui';

const REASON: Record<string, string> = {
  UNDERAGE: 'Looks or sounds under 18',
  ILLEGAL: 'Illegal',
  REAL_PERSON: 'Looks like a real person',
  HARMFUL: 'Harmful',
  OTHER: 'Something else',
};

/** Admin → Reports: what users flagged, newest first. */
export function Reports() {
  const { call } = useApp();
  const [list, setList] = useState<AdminReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<AdminReport[]>('/admin/reports')
      .then(setList)
      .catch((e: unknown) => setError(errMsg(e)));
  }, [call]);

  async function resolve(id: string) {
    try {
      await call(`/admin/reports/${id}/resolve`, { method: 'POST' });
      setList((all) => all?.filter((r) => r.id !== id) ?? all);
    } catch (e) {
      setError(errMsg(e));
    }
  }

  async function takeDown(r: AdminReport) {
    try {
      await call(`/admin/live-messages/${r.liveMessageId}`, { method: 'DELETE' });
      setList((all) => all?.map((x) => (x.liveMessageId === r.liveMessageId ? { ...x, liveMessageId: null } : x)) ?? all);
    } catch (e) {
      setError(errMsg(e));
    }
  }

  return (
    <>
      {error && <Notice>{error}</Notice>}
      {!list && !error && <div className="wait h-40" />}
      {list?.length === 0 && <Empty title="All clear">There are no open reports.</Empty>}
      <ul className="flex flex-col gap-4">
        {list?.map((r) => (
          <li key={r.id} className="flex flex-wrap gap-4 border-t border-rule pt-4 first:border-0 first:pt-0">
            {r.media?.url && (
              <a href={r.media.url} target="_blank" rel="noreferrer" aria-label="Open full size">
                {r.media.type === 'VIDEO' ? (
                  <video src={r.media.url} muted playsInline preload="metadata" className="h-28 w-24 rounded-2xl object-cover" />
                ) : (
                  <img src={r.media.url} alt="Reported photo" className="h-28 w-24 rounded-2xl object-cover" />
                )}
              </a>
            )}
            <div className="flex min-w-60 flex-1 flex-col gap-1">
              <p className="font-medium text-fg">
                {r.companionName}: {REASON[r.reason] ?? r.reason}
              </p>
              {r.text && <blockquote className="border-l-2 border-rule pl-3">{r.text}</blockquote>}
              {r.details && <p className="text-fg">{r.details}</p>}
              <p className="text-sm">
                {r.userEmail}, {formatDate(r.createdAt)}
              </p>
            </div>
            {r.liveMessageId && (
              <button className={ghost} onClick={() => void takeDown(r)}>
                Take the message down
              </button>
            )}
            <button className={ghost} onClick={() => void resolve(r.id)}>
              Mark as handled
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
