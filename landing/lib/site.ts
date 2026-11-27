/**
 * Public URLs (set per environment; never hardcode a domain):
 *   local:   SITE=http://localhost:3002        APP=http://localhost:3000
 *   testing: SITE=https://givoraworld.com      APP=https://app.givoraworld.com
 *   launch:  SITE=https://pampr.io             APP=https://app.pampr.io
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3002').replace(/\/+$/, '');
export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

/** Absolute link into the dashboard app (e.g. appHref('/signin')). */
export const appHref = (path: string) => `${APP_URL}${path}`;
