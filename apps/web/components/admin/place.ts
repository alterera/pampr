export const SECTIONS = ['overview', 'companions', 'media', 'test', 'home', 'series', 'packs', 'clips', 'live', 'costs', 'plans', 'codes', 'members', 'reports', 'ai'] as const;
export type Section = (typeof SECTIONS)[number];

/** A spot in the admin panel: /admin?s=section&c=companion&v=view */
export interface Place {
  section: Section;
  /** The id of a companion, series or pack, or "new". */
  who?: string;
  view?: string;
}

export function hrefOf({ section, who, view }: Place) {
  const q = new URLSearchParams({ s: section });
  if (who) q.set('c', who);
  if (view) q.set('v', view);
  return `/admin?${q}`;
}
