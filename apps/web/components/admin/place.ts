export const SECTIONS = ['overview', 'companions', 'media', 'calendar', 'reports', 'ai', 'billing'] as const;
export type Section = (typeof SECTIONS)[number];

/** A spot in the admin panel: /admin?s=section&c=companion&v=view */
export interface Place {
  section: Section;
  /** A companion's id, or "new". */
  who?: string;
  view?: string;
}
