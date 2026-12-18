/**
 * Public URLs (set per environment; never hardcode a domain):
 *   local:   SITE=http://localhost:3002        (apps/landing)
 *   testing: SITE=https://givoraworld.com      (this app runs on app.givoraworld.com)
 *   launch:  SITE=https://pampr.io             (this app runs on app.pampr.io)
 * The landing page and legal pages (About/Terms/Privacy/Contact) live in the separate
 * apps/landing project; this dashboard links to them with siteHref().
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3002').replace(/\/+$/, '');

/** Absolute link to the landing site (e.g. siteHref('/terms')). */
export const siteHref = (path: string) => `${SITE_URL}${path}`;
