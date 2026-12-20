export const SECTIONS = ['overview', 'companions', 'media', 'test', 'calendar', 'costs', 'plans', 'codes', 'members', 'reports', 'ai'] as const;
export type Section = (typeof SECTIONS)[number];

/** A spot in the admin panel: /admin?s=section&c=companion&v=view */
export interface Place {
  section: Section;
  /** A companion's id, or "new". */
  who?: string;
  view?: string;
}

export function hrefOf({ section, who, view }: Place) {
  const q = new URLSearchParams({ s: section });
  if (who) q.set('c', who);
  if (view) q.set('v', view);
  return `/admin?${q}`;
}
