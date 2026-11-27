/**
 * Public URLs (set per environment; never hardcode a domain):
 *   local:   SITE=http://localhost:3000        APP=http://app.localhost:3000
 *   testing: SITE=https://givoraworld.com      APP=https://app.givoraworld.com
 *   launch:  SITE=https://pampr.io             APP=https://app.pampr.io
 * When NEXT_PUBLIC_APP_URL is empty the app runs on the same origin as the landing
 * page (Vercel previews, LAN testing): links stay relative and nothing is split.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/+$/, '');

/** Absolute link into the dashboard (e.g. appHref('/signin')). */
export const appHref = (path: string) => `${APP_URL}${path}`;
